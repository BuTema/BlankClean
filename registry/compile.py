"""Generate matching UI and native command allowlists from released MIoT schemas."""
import json
import re
import sys
from pathlib import Path

names = dict(ov71gl="S40 Pro", b108gl="S20+", d109gl="X20 Max", c102gl="X20+", e101gb="S40C")
names.update(b106eu="S12", b106bk="T12", b112="E10", b112gl="E12", b112bk="E10C",
             c108="E5", d106gl="S20", c101eu="X20", d102gl="X20 Pro", ov81gl="S40", ov51gl="H40",
             ov42gl="H50 Pro", ov43gb="H50", ov21gl="Robot Vacuum 5 Pro", ov31gl="Robot Vacuum 5",
             qv41gl="H50 Pro Roller", qv42gl="H50 Roller", pv32gl="Robot Vacuum 6", pv11gl="Robot Vacuum 6 Max",
             pv21gl="Robot Vacuum 6 Pro",pv51gl="S60+",pv81gl="S60")
statuses = {
    1:"idle sleep",2:"charging",3:"breakcharging",4:"sweeping cleaning",
    5:"pause paused",6:"gocharging returning",7:"gowash gowashing",8:"remote remoteclean",
    9:"charged chargingcompleted",10:"mapping buildingmap building",11:"updating upgrading",
    12:"multitaskstationworking",13:"multitaskrecharge",14:"stationworking washing drying dustcollecting",
    15:"error",16:"sweepingandmopping sweepmop",17:"mopping",18:"mappingpause",19:"gochargebreak",
    20:"washbreak washingmoppause",21:"gochargebuildingmap",22:"stationassistingcleaning",
    23:"stationassistingcleaned",24:"gochargeinstationassistingcleaning"}
values = dict(status=statuses,charging={1:"charging",2:"notcharging",3:"notchargeable",4:"chargingcompleted chargingcompetely",5:"gocharging"}, fan={1:"silent quiet",2:"basic standard normal",3:"strong powerful",4:"fullspeed turbo"},
    mode={1:"sweep sweeping",2:"mop mopping",3:"sweepmop sweepandmop sweepingandmopping",4:"sweepbeforemopping sweepthenmop"},
    water={0:"off",1:"level1 low",2:"level2 medium",3:"level3 high"},
    times={1:"onetime once",2:"twotime twotimes twice",3:"threetime threetimes"},
    route={1:"quick",2:"daily",3:"careful"},avoid={0:"lesscollisions",1:"highcoverage"},
    carpet={0:"selfadaption",1:"avoid",2:"ignore",3:"span"})
brands=dict(xiaomi="Xiaomi",mijia="Mijia",roborock="Roborock",ijai="IJAI",viomi="Viomi",roidmi="Roidmi",dreame="Dreame")

def kind(p):
    return p['type'].split(':')[3]

def translate(p, key):
    labels={word:number for number,words in values[key].items() for word in words.split()}
    result={}
    for v in p.get('value-list',[]):
        desc=re.sub('[^a-z0-9]','',v['description'].lower())
        if desc in labels and isinstance(v['value'],int):
            result[v['value']]=labels[desc]
    return result

def profile(model, spec):
    brand,_,code=model.split('.')
    modern = brand=='xiaomi' and code in ('ov71gl','d109gl','e101gb','d102gl','ov81gl','ov51gl','ov31gl','ov21gl')
    read,actions,enum,writes,boolean={},{},{},{},[]
    result=dict(name=brands[brand]+' '+(names.get(code,code.upper()) if brand=='xiaomi' else code.upper()),
                read=read,actions=actions,enums=enum,writes=writes,bools=boolean,kind='miot')
    props={}
    acts={}
    count=0
    for s in sorted(spec['services'],key=lambda t:t['iid']):
        service=kind(s)
        if service=='brush-cleaner':
            count+=1
            if count==2:service='side'
        for p in s.get('properties',[]):
            if 'read' in p.get('access',[]):
                props.setdefault(service+'.'+kind(p),(s['iid'],p))
        for a in s.get('actions',[]):
            acts[service+'.'+kind(a)]=(s['iid'],a['iid'],a.get('in',[]))
    def field(key, options, writable=False):
        for option in options.split():
            if option not in props:continue
            si,p=props[option]
            if key.endswith('Hours') and p.get('unit') not in ('hours','hour'):continue
            if key=='time' and p.get('unit') not in ('seconds','minutes'):continue
            if key=='area' and not (modern or code in ['b108gl','c102gl'] or option.startswith('vacuum-extend.')):continue
            if key=='volume' and p.get('value-range')!=[0,100,1]:continue
            allowed=[]
            if key in values:
                mapping=translate(p,key)
                if len(mapping)<2:continue
                enum[key]=mapping
                if len(mapping)==len(set(mapping.values())):allowed=sorted(mapping.values())
            elif key=='volume':allowed=[0,100]
            elif p['format']=='bool':
                boolean.append(key)
                allowed=[0,1]
            if writable and 'write' in p.get('access',[]) and allowed:writes[key]=allowed
            if key=='time' and p.get('unit')=='minutes':result['minutes']=True
            if key=='area' and option.startswith('vacuum-extend.'):result['meters']=True
            read[key]=[si,p['iid']]
            break
    field('status','vacuum.status')
    field('battery','battery.battery-level')
    if model!='xiaomi.vacuum.ov71gl':
        field('charging','battery.charging-state')
        field('voltage','battery.voltage')
        field('lock','physical-controls-locked.physical-controls-locked')
        field('locked','physical-controls-locked.current-physical-control-lock')
        field('pads','vacuum.mop-status')
        field('sleep','vacuum.sleep-status')
        field('positioning','vacuum.location-status')
    for key in ['time','area']:field(key,'vacuum.cleaning-'+key+' vacuum-extend.cleaning-'+key)
    field('mode','vacuum.sweep-mop-type vacuum.mode',True)
    field('fan','vacuum.suction-level vacuum.mode',True)
    field('water','vacuum.mop-water-output-level vacuum-extend.mop-mode',True)
    field('times','vacuum.clean-times',True)
    field('volume','alarm.volume audio.volume',True)
    field('faults','vacuum.fault-ids vacuum.fault')
    for key,service in [('brush','brush-cleaner'),('side','side'),('filter','filter'),('mop','mop')]:
        prefix=service+'.'+('brush' if key in ('brush','side') else key)+'-'
        field(key,prefix+'life-level')
        field(key+'Hours',prefix+'left-time')
    for key,prop in dict(route='sweep-route',avoid='obstacle-avoidance-strategy',carpet='carpet-cleaning-method',
                         boost='carpet-boost',deep='carpet-deep-cleaning',first='sweep-carpet-first',
                         padSwing='mop-outer-swing',brushSwing='brush-outswing').items():
        field(key,'vacuum.'+prop+' vacuum-extend.'+prop,True)
    def action(key, choices):
        for name in choices.split():
            if name in acts and not acts[name][2]:
                actions[key]=list(acts[name][:2])
                return
    action('start','vacuum.start-sweep')
    action('stop','vacuum.stop-sweeping')
    action('home','vacuum.stop-and-gocharge battery.start-charge')
    action('pause','vacuum.pause-sweeping')
    action('resume','vacuum.continue-sweep vacuum-extend.continue-sweep')
    action('locate','identify.identify vacuum-extend.find-vacuum audio.position')
    if 'vacuum-extend.stop-clean' in acts and (brand=='dreame' or code=='c102gl'):
        action('stop','vacuum-extend.stop-clean')
        action('pause','vacuum.stop-sweeping')
        action('resume','vacuum.start-sweep')
    if modern:
        field('job','vacuum.sweep-type')
        field('rooms','vacuum.room-information')
        for key,name,idx,params in [('rooms','start-vacuum-room-sweep',16,[15]),('zone','start-zone-sweep',37,[12]),
                ('skip','skip-cleaning',52,[15]),('spot','spot-cleaning',59,[]),('enter','enter-remote',28,[]),
                ('exit','exit-remote',29,[]),('drive','remote-control',26,[39])]:
            if acts.get('vacuum.'+name)==(2,idx,params):actions[key]=[2,idx]
    if modern or code=='b108gl':
        field('object','vacuum-map.map-obj-name')
        if 'object' in read:result['map']='grid'
    if code=='c102gl':
        read['object']=[6,8]
        result['map']='dreame'
    if brand=='xiaomi' and code in ('c102gl','d109gl','d102gl','ov31gl','ov21gl'):
        for key,name in dict(dust='start-dust-arrest',wash='start-mop-wash',dry='start-dry',
                             stopWash='stop-mop-wash',stopDry='stop-dry').items():action(key,'vacuum.'+name)
    if not {'status','battery'}<=read.keys() or not {'start','stop','home'}<=actions.keys():return
    if not {1,4}<=set(enum['status'].values()):return
    assert len(set(map(tuple,read.values())))==len(read)
    return result

profiles={}
for path in sorted(Path(sys.argv[1]).glob('*.json')):
    p=profile(path.stem,json.loads(path.read_text()))
    if p:profiles[path.stem]=p
for code,name in dict(v1='Mi Robot Vacuum',s4='S4',s5='S5',s5e='S5 Max',s6='S6',a08='S6 Pure',m1s='1S',t6='T6',a15='S7',a10='S6 MaxV').items():
    model=('rockrobo' if code=='v1' else 'roborock')+'.vacuum.'+code
    profiles[model]=dict(name=('Xiaomi ' if code=='v1' else 'Roborock ')+name,kind='miio',
        read={},writes={},bools=[],actions=dict(start='app_start',pause='app_pause',stop='app_stop',
        home='app_charge',resume='app_start',locate='find_me'),
        enums=dict(status={1:0,2:1,3:1,4:8,5:4,6:6,7:8,8:2,9:15,10:5,11:4,12:15,13:0,14:11,15:6,16:4,17:4,18:4,22:12,23:14,26:7,100:9,101:0}))
Path('src/models.json').write_text(json.dumps(profiles,ensure_ascii=False,separators=(',',':'),sort_keys=True))
print('Profiles',len(profiles),'MIoT',sum(p['kind']=='miot' for p in profiles.values()),'brands',
      {b:sum(m.startswith(b+'.') for m in profiles) for b in brands})
for code in ('ov71gl','c102gl','b108gl','d109gl','e101gb'):
    p=profiles['xiaomi.vacuum.'+code]
    print(p['name'],p['writes'],p['actions'],p['read'])
