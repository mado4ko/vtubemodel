"""Build a separate local Stream Deck XL profile without editing installed profiles."""
import json, os, secrets, struct, uuid, zipfile, zlib
from pathlib import Path

root = Path(__file__).resolve().parent
keyfile = root / '.deck-key'
if not keyfile.exists():
    keyfile.write_text(secrets.token_hex(24), encoding='ascii')
key = keyfile.read_text(encoding='ascii').strip()
url = 'http://127.0.0.1:%d/deck' % int(os.getenv('PENGU_PORT', 17863))
buttons = []

def add(label, color, action, **values):
    buttons.append((label, color, dict(action=action, key=key, **values)))

for tag, title in zip('laugh stare panic fly sleep love dizzy frost rave tiny quake bonk'.split(),
                      'Хохот Взгляд Паника Полёт Сон Любовь Звёзды Метель Танцы Мини Бомбит Боньк'.split()):
    add(title, '78391b', 'play', id=tag)
for slot in range(1, 5):
    add('P'+str(slot), '543582', 'preset', slot=slot)
for mode, title in zip('left open right closed auto'.split(),'Влево Прямо Вправо Закрыть Авто'.split()):
    add(title, '114e64', 'settings', gaze=mode)
add('Моргнуть','114e64','blink')
add('ДОНАТ','bd7508','play',id='donation')
add('СТОП','aa202b','stop')
for model, title in zip('main felt psy duo'.split(),'Медовый Плюш Психо Дуэт'.split()):
    add(title, '145744', 'settings', model=model)
add('САБ','9538d3','play',id='subscription')
buttons[-1],buttons[-2]=buttons[-2],buttons[-1]
for hat, title in zip('none prop winter'.split(),['Без шапки','Винт','Зима']):
    add(title, '353f79', 'settings', hat=hat)

def uid():
    return str(uuid.uuid4())

def tile(hexcolor):
    # Native key labels stay editable. The background only marks the group.
    def chunk(tag, data):
        return struct.pack('>I',len(data))+tag+data+struct.pack('>I',zlib.crc32(tag+data))
    rgb=bytes.fromhex(hexcolor)
    rows=b''.join(b'\0'+bytes(min(255,int(c*(1.28-y/240))) for c in rgb)*144 for y in range(144))
    return (b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',144,144,8,2,0,0,0))+
            chunk(b'IDAT',zlib.compress(rows))+chunk(b'IEND',b''))

folder=uid().upper()+'.sdProfile/'
page=uid()
directory=folder+'Profiles/'+page.upper()+'/'
actions={}
manifest={'Name':'PenguTube Live','Version':'3.0','Device':{'Model':'20GAT9901'},
          'Pages':{'Current':page,'Default':page,'Pages':[page]}}
plugin={'Name':'Web Requests','UUID':'gg.datagram.web-requests','Version':'0.1.1.0'}
target=root.parent/'PenguTube-Live.streamDeckProfile'
with zipfile.ZipFile(target,'w',zipfile.ZIP_DEFLATED) as archive:
    archive.writestr(folder+'manifest.json',json.dumps(manifest))
    for i,(title,color,command) in enumerate(buttons):
        image='Images/'+uid().replace('-','').upper()+'.png'
        archive.writestr(directory+image,tile(color))
        actions[f'{i%8},{i//8}']={
            'ActionID':uid(),'GenerationID':uid(),'LinkedTitle':True,
            'Name':'HTTP Request','Plugin':plugin,'Resources':None,
            'Settings':{'url':url,'method':'POST','contentType':'application/json',
                        'headers':'','body':json.dumps(command)},
            'State':0,'States':[{'Title':title,'Image':image,'TitleAlignment':'middle',
                                 'FontSize':11 if len(title)>7 else 13,'FontWeight':700,
                                 'TitleColor':'#ffffff','ShowTitle':True}],
            'UUID':'gg.datagram.web-requests.http'}
    layout={'Controllers':[{'Type':'Keypad','Actions':actions}],'Icon':'','Name':'PenguTube'}
    archive.writestr(directory+'manifest.json',json.dumps(layout,ensure_ascii=False))
print(target)
