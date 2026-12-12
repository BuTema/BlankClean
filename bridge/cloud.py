"""BlankClean cloud adapter. Private pipes only. No local HTTP listener."""
import base64
import json
import sys
import logging
from urllib.parse import urlparse
import requests
from xcloud.connector import _XiaomiCloudConnector
from xcloud.errors import XiaomiCloudAuthError
from xiaomi_vacuum_sdk import MapRenderer, Palette, RenderOptions

MODEL = "xiaomi.vacuum.ov71gl"
REGIONS = {"ru", "de", "sg", "tw", "us", "i2"}
logging.disable(logging.CRITICAL)


class Meter(requests.adapters.HTTPAdapter):
    """Emit one constant marker per HTTP attempt, without headers or URL."""
    def send(self, request, **kwargs):
        print("BC_REQUEST", file=sys.stderr, flush=True)
        return super().send(request, **kwargs)


def metered(session):
    for scheme in ("https://", "http://"):
        session.mount(scheme, Meter())
    return session


def output(**result):
    print(json.dumps(result, ensure_ascii=True), flush=True)


def image(data):
    return base64.b64encode(data).decode("ascii")


def render_full(data, did, model=MODEL):
    colors = ((39,91,85),(52,73,113),(116,91,58),(79,69,106),(38,86,109))
    palette = Palette(wall=(187,205,216),floor=(63,82,92),path=(140,250,218),
                      room_colors=colors*2, charger=(70,229,169), vacuum_outline=(24,44,55))
    renderer = MapRenderer(RenderOptions(scale=6,palette=palette,border=22,path_width=3))
    if model == "xiaomi.vacuum.c102gl":
        from xiaomi_vacuum_sdk.map.dreame_map_decoder import DreameMapDecoder
        return renderer.render_map_data(DreameMapDecoder().decode(data))
    return renderer.render_map(data, model=model, device_id=did)


def render(data, did):
    return render_full(data, did).png


def geometry(result, model=MODEL):
    from xiaomi_vacuum_sdk.map.map_point import MapPoint
    from xiaomi_vacuum_sdk.map.coordinate_system import CoordinateSystem
    m = result.map_data
    coords = CoordinateSystem.for_map(m, 1)
    def xy(p):
        return [round(v, 2) for v in coords.to_image(p)]
    def at(p):
        return xy(p) + [p.angle] if p else None
    def polys(group):
        return [[xy(q) for q in zone.corners()] for zone in group]
    lines = []
    # Combine adjacent runs vertically. Keep the device origin for inverse projection.
    prev = {}
    for y in range(m.height):
        start = (m.height - 1 - y) * m.width
        row = m.pixels[start:start + m.width]
        x, active = 0, {}
        while x < m.width:
            value = row[x]
            stop = x+1
            while stop < m.width and row[stop] == value:
                stop += 1
            if value:
                room = (-1 if value > 63 else (value+(-2 if model=="xiaomi.vacuum.c102gl" else 7) if value>=3 else 0))
                key = (x, stop, room)
                if key in prev:
                    block = prev[key]
                    block[3] += 1
                else:
                    block = [x, y, stop-x, 1, room]
                    lines.append(block)
                active[key] = block
            x = stop
        prev = active
    path = [xy(p)+[int(p.travel)] for p in m.path]
    if len(path)>24000:
        path = path[::(len(path)+23999)//24000]+[path[-1]]
    return dict(width=m.width, height=m.height, mm=m.resolution,
        bounds=[round(m.origin_x),round(m.origin_y),round(m.origin_x+(m.width-1)*m.resolution),
                round(m.origin_y+(m.height-1)*m.resolution)], blocks=lines,
        bot=at(m.vacuum), dock=at(m.charger), path=path,
        restricted=polys(m.no_go_zones),dry=polys(m.no_mop_zones),zones=polys(m.zones),
        walls=[[xy(MapPoint(w.start_x,w.start_y)),xy(MapPoint(w.end_x,w.end_y))] for w in m.virtual_walls])


def pair(c, region):
    pic,url,seconds = c.start_qr_login()
    if not pic.startswith((b"\x89PNG", b"\xff\xd8", b"GIF8")) or urlparse(url).scheme != "https":
        return output(error="Xiaomi не вернула QR-код.")
    output(qr=image(pic))
    if not c.poll_qr_login(url,min(330,int(seconds))):
        return output(error="Время входа истекло. Запросите новый код.")
    devices = {}
    for d in c.iter_devices(region):
        if ".vacuum." in (d.model or "") and d.token:
            devices[d.device_id] = dict(model=d.model, ip=d.local_ip or "", name=d.name, token=d.token, did=str(d.device_id))
    if not devices:
        return output(error="Нет роботов с доступным токеном miIO. Проверьте регион и аккаунт владельца в Xiaomi Home.")
    output(devices=list(devices.values()),session=dict(user_id=c.user_id,service_token=c.service_token,
           ssecurity=c.ssecurity,device_id=c.device_id),region=region)


def fetch(c, req):
    c.restore_session(**req["session"])
    url = c.get_map_url(req["region"],req["object"])
    if not url or urlparse(url).scheme != "https":
        return output(error="Нет ссылки на карту. Проверьте, что карта сохранена в Xiaomi Home.")
    with metered(requests.Session()) as download, download.get(url,timeout=12,stream=True,allow_redirects=False) as response:
        if response.status_code != 200:
            return output(error="Карта пока недоступна в Xiaomi Home.")
        data = response.raw.read(16 * 1024 * 1024, decode_content=True)
    model = req.get("model", MODEL)
    result = render_full(data, req["did"], model)
    output(png=image(result.png),scene=geometry(result, model))


def main():
    req=json.loads(sys.stdin.readline())
    if req.get("op") == "dreame":
        from dreame import serve
        return serve(req, metered(requests.Session()), sys.stdin, output)
    if req.get("region") not in REGIONS:
        return output(error="Проверьте регион Xiaomi Home.")
    connector=_XiaomiCloudConnector()
    metered(connector._session)
    try:
        if req.get("op") == "login":
            pair(connector,req["region"])
        elif req.get("op")=="address":
            connector.restore_session(**req["session"])
            for d in connector.iter_devices(req["region"]):
                if str(d.device_id) == req["did"] and d.model == req.get("model", MODEL):
                    return output(ip=d.local_ip)
            output(ip=None)
        elif req.get("op")=="map":
            fetch(connector,req)
    except XiaomiCloudAuthError:
        output(error="Сеанс истёк. Подключитесь по QR-коду заново.")
    except requests.RequestException:
        output(error="Нет связи с Xiaomi. Проверьте интернет и повторите попытку.")
    except Exception:
        output(error="Не удалось прочитать карту Xiaomi." if req.get("op")=="map" else "Ошибка входа в Xiaomi Home. Проверьте регион или используйте локальный доступ.")


if __name__=="__main__":
    main()
