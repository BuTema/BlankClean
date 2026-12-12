import Foundation
import Darwin

// Run on a worker thread. Only browse the dedicated miIO service on the local link.
private final class MiioBrowser: NSObject, NetServiceBrowserDelegate, NetServiceDelegate {
    private let browser = NetServiceBrowser()
    private var services: [NetService] = []
    private var names: [String: String] = [:]
    func netServiceBrowser(_ browser: NetServiceBrowser, didFind service: NetService, moreComing: Bool) {
        guard services.count < 48 else { return }
        services.append(service)
        service.delegate = self
        service.resolve(withTimeout: 1.2)
    }
    func netServiceDidResolveAddress(_ sender: NetService) {
        guard sender.port == 54321 else { return }
        for address in sender.addresses ?? [] {
            guard address.count >= MemoryLayout<sockaddr_in>.size else { continue }
            var v4 = sockaddr_in()
            _ = withUnsafeMutableBytes(of: &v4) { address.copyBytes(to: $0) }
            guard v4.sin_family == AF_INET else { continue }
            var buf = [CChar](repeating: 0, count: Int(INET_ADDRSTRLEN))
            if inet_ntop(AF_INET, &v4.sin_addr, &buf, socklen_t(buf.count)) != nil {
                names[String(cString: buf)] = String(sender.name.prefix(96))
            }
        }
    }
    func browse() -> [String: String] {
        browser.delegate = self
        browser.searchForServices(ofType: "_miio._udp.", inDomain: "local.")
        let end = Date(timeIntervalSinceNow: 1.55)
        while end.timeIntervalSinceNow > 0 && RunLoop.current.run(mode: .default, before: end) {}
        browser.stop()
        for service in services { service.stop() }
        return names
    }
}

@_cdecl("bc_bonjour")
public func bonjour(_ buffer: UnsafeMutablePointer<UInt8>, _ limit: Int) -> Int {
    autoreleasepool {
        let names = MiioBrowser().browse()
        guard let data = try? JSONSerialization.data(withJSONObject: names),
              data.count <= limit else { return 0 }
        data.copyBytes(to: buffer, count: data.count)
        return data.count
    }
}
