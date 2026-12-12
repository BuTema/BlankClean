import AppKit
import Network
import AVFoundation
import Speech
import UserNotifications

private typealias Sink = @convention(c) (UnsafePointer<CChar>) -> Void
private var desk: Desktop?

@_cdecl("bc_boot")
public func boot(_ sink: @escaping @convention(c) (UnsafePointer<CChar>) -> Void) {
    DispatchQueue.main.async { desk = Desktop(sink) }
}

@_cdecl("bc_desktop")
public func desktop(_ raw: UnsafePointer<CChar>) {
    let json = String(cString: raw)
    DispatchQueue.main.async {
        guard let data=json.data(using: .utf8), let msg=try? JSONSerialization.jsonObject(with:data) as? [String:Any] else {return}
        desk?.receive(msg)
    }
}

private final class Desktop:NSObject,UNUserNotificationCenterDelegate {
    private let network=NWPathMonitor()
    private var firstNetwork=true
    private let sink:Sink
    private let status=NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
    private let menu=NSMenu()
    private let state=NSMenuItem()
    private var widget:NSPanel?
    private let headline=NSTextField(labelWithString:"BlankClean")
    private let detail=NSTextField(labelWithString:"")
    private let button=NSButton(title:"Уборка",target:nil,action:nil)
    private var english=false
    private let dockButton=NSButton(title:"На базу",target:nil,action:nil)
    private let mapButton=NSButton(title:"Карта",target:nil,action:nil)
    private let ruMenu=["Открыть BlankClean","Показать или скрыть виджет","Карта уборки","Начать или приостановить","На базу","Голосовая команда","Завершить BlankClean"]
    private let enMenu=["Open BlankClean","Toggle widget","Cleaning map","Start or pause","Return to dock","Voice command","Quit BlankClean"]
    private var live=false
    private var departure:Timer?
    private var last:Date = Date()
    private var recognizer:SFSpeechRecognizer?
    private var engine:AVAudioEngine?
    private var recognition:SFSpeechRecognitionTask?
    private var recognitionID=0
    private var best=""
    private var notifyEnabled=false
    init(_ f:@escaping Sink){
        sink=f
        super.init()
        let symbol=NSImage(systemSymbolName:"circle.circle.fill",accessibilityDescription:"BlankClean")
        symbol?.isTemplate=true
        status.button?.image=symbol
        status.button?.imagePosition = .imageLeft
        status.button?.toolTip="BlankClean"
        state.title="BlankClean"
        menu.autoenablesItems=false
        state.isEnabled=false
        menu.addItem(state)
        for (i,title) in ruMenu.enumerated(){
            if [0,3,6].contains(i){menu.addItem(.separator())}
            let item=NSMenuItem(title:title,action:#selector(action(_:)),keyEquivalent:"")
            item.target=self;item.tag=i+1;menu.addItem(item)
        }
        status.menu=menu
        network.pathUpdateHandler = { [weak self] path in
            guard let self else { return }
            defer { self.firstNetwork=false }
            if !self.firstNetwork && path.status == .satisfied { self.send("network") }
        }
        network.start(queue:.main)
        NSWorkspace.shared.notificationCenter.addObserver(self,selector:#selector(wokeUp),
            name:NSWorkspace.didWakeNotification,object:nil)
        UNUserNotificationCenter.current().delegate=self
    }
    private func send(_ s:String){s.withCString{sink($0)}}
    @objc private func wokeUp(_ note: Notification){send("network")}
    @objc func action(_ sender:NSObject){
        let tag=(sender as? NSMenuItem)?.tag ?? (sender as? NSButton)?.tag ?? 0
        switch tag {
        case 1: send("open")
        case 2: toggle()
        case 3: send("map")
        case 4: send("toggle")
        case 5: send("home")
        case 6: send("voice")
        case 7: NSApp.terminate(nil)
        default: break
        }
    }
    private func toggle(){
        if let panel=widget {
            if panel.isVisible{panel.orderOut(nil)}else{panel.orderFrontRegardless()}
            return
        }
        let p=NSPanel(contentRect:NSRect(x:0,y:0,width:288,height:152),styleMask:[.titled,.closable,.nonactivatingPanel,.fullSizeContentView],backing:.buffered,defer:false)
        p.titleVisibility = .hidden
        p.titlebarAppearsTransparent=true
        p.isMovableByWindowBackground=true
        p.level = .floating
        p.collectionBehavior = [.canJoinAllSpaces,.fullScreenAuxiliary]
        p.hidesOnDeactivate=false
        p.isReleasedWhenClosed=false
        let v=NSVisualEffectView(frame:p.contentView!.bounds)
        v.material = .hudWindow
        v.state = .active
        v.appearance=NSAppearance(named:.darkAqua)
        p.contentView=v
        let icon=NSImageView(frame:NSRect(x:13,y:65,width:60,height:60))
        icon.image=NSApp.applicationIconImage
        v.addSubview(icon)
        headline.frame=NSRect(x:78,y:94,width:198,height:26)
        headline.font = .systemFont(ofSize:16,weight:.semibold)
        detail.frame=NSRect(x:78,y:63,width:198,height:31)
        detail.font = .systemFont(ofSize:12)
        detail.textColor = .secondaryLabelColor
        v.addSubview(headline);v.addSubview(detail)
        for (i,b) in [button,dockButton,mapButton].enumerated(){
            b.frame=NSRect(x:11+CGFloat(i)*89,y:16,width:88,height:33)
            b.bezelStyle = .rounded;b.target=self;b.action=#selector(action(_:));b.tag=[4,5,3][i]
            v.addSubview(b)
        }
        if let r=NSScreen.main?.visibleFrame{p.setFrameTopLeftPoint(NSPoint(x:r.maxX-311,y:r.maxY-18))}
        p.setFrameAutosaveName("BlankCleanMini")
        p.orderFrontRegardless()
        widget=p
    }
    func userNotificationCenter(_ center:UNUserNotificationCenter,willPresent n:UNNotification,withCompletionHandler h:@escaping(UNNotificationPresentationOptions)->Void){h([.banner,.list])}
    func receive(_ m:[String:Any]){
        let text=m["text"] as? String ?? ""
        switch m["kind"] as? String {
        case "state":
            english=m["language"] as? String == "en"
            let titles=english ? enMenu : ruMenu
            for item in menu.items where (1...titles.count).contains(item.tag) { item.title=titles[item.tag-1] }
            dockButton.title=english ? "Dock" : "На базу"
            mapButton.title=english ? "Map" : "Карта"
            live=m["live"] as? Bool ?? false
            state.title=text
            headline.stringValue=m["short"] as? String ?? text
            headline.toolTip=text
            detail.stringValue=m["detail"] as? String ?? ""
            status.button?.title=live ? " "+(m["charge"] as? String ?? "") : ""
            button.title=(m["playing"] as? Bool == true) ? (english ? "Pause":"Пауза"):(english ? "Clean":"Уборка")
        case "widget":toggle()
        case "voice": listen()
        case "endVoice": stopVoice()
        case "alerts":
            notifyEnabled = text=="on"
            if notifyEnabled { UNUserNotificationCenter.current().requestAuthorization(options:[.alert,.sound]) { ok,_ in
                DispatchQueue.main.async { if !ok{self.notifyEnabled=false;self.send("denied")} }
            }}
        case "notice":
            if live && notifyEnabled && !text.isEmpty{
                let c=UNMutableNotificationContent()
                c.title="BlankClean";c.body=text;c.sound = .default
                UNUserNotificationCenter.current().add(UNNotificationRequest(identifier:UUID().uuidString,content:c,trigger:nil))
            }
        case "away":
            departure?.invalidate();departure=nil;last=Date()
            if text=="on"{
                departure=Timer.scheduledTimer(withTimeInterval:12,repeats:true){[weak self] _ in self?.checkDeparture()}
            }
        default: break
        }
    }
    // Only read an explicitly opted-in Shortcuts signal, never coordinates.
    private func checkDeparture(){
        let url=FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Mobile Documents/com~apple~CloudDocs/Shortcuts/BlankClean.txt")
        guard let v=try? url.resourceValues(forKeys:[.contentModificationDateKey,.fileSizeKey,.isRegularFileKey,.isSymbolicLinkKey]),
              v.isRegularFile==true,v.isSymbolicLink != true,let d=v.contentModificationDate, d>last,
              d<=Date(),Date().timeIntervalSince(d)<120,(v.fileSize ?? 1000)<64,
              let s=try? String(contentsOf:url,encoding:.utf8) else{return}
        last=d
        if live && s.trimmingCharacters(in:.whitespacesAndNewlines)=="AWAY"{send("away")}
    }
    private func listen(){
        stopVoice()
        let id=recognitionID
        SFSpeechRecognizer.requestAuthorization{ auth in
            guard auth == .authorized else{DispatchQueue.main.async{if self.recognitionID==id{self.send("speechError")}};return}
            AVCaptureDevice.requestAccess(for:.audio){ allowed in
                DispatchQueue.main.async {
                    guard id==self.recognitionID else{return}
                    guard allowed, let r=SFSpeechRecognizer(locale:Locale(identifier:self.english ? "en-US":"ru-RU")),r.isAvailable,r.supportsOnDeviceRecognition else{self.send("speechError");return}
                    self.recognizer=r
                    let request=SFSpeechAudioBufferRecognitionRequest()
                    request.requiresOnDeviceRecognition=true;request.shouldReportPartialResults=true
                    let audio=AVAudioEngine(),input=audio.inputNode,fmt=input.outputFormat(forBus:0)
                    guard fmt.sampleRate>0,fmt.channelCount>0 else{self.send("speechError");return}
                    input.installTap(onBus:0,bufferSize:1024,format:fmt){buffer,_ in request.append(buffer)}
                    self.engine=audio
                    do{try audio.start()}catch{self.stopVoice();self.send("speechError");return}
                    self.send("listening")
                    self.recognition=r.recognitionTask(with:request){ result,err in
                        DispatchQueue.main.async{
                            guard id==self.recognitionID else{return}
                            if let text=result?.bestTranscription.formattedString{self.best=text}
                            if result?.isFinal==true || err != nil {self.finish(id)}
                        }
                    }
                    DispatchQueue.main.asyncAfter(deadline:.now()+5){self.finish(id)}
                }
            }
        }
    }
    private func finish(_ id:Int){
        guard id==recognitionID else{return}
        let result=best;stopVoice();send("heard:"+result)
    }
    private func stopVoice(){
        recognitionID += 1
        engine?.stop();engine?.inputNode.removeTap(onBus:0);engine=nil
        recognition?.cancel();recognition=nil;recognizer=nil;best=""
    }
}
