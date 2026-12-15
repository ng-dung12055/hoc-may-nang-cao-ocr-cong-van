import json,hashlib,pathlib,urllib.request,sys,shutil
sys.stdout.reconfigure(encoding='utf8')
_G=pathlib.Path(__file__).resolve().parents[4]; R=_G/'he_thong_quan_ly_cong_van_di_va_den-main'; R=R if R.exists() else _G; O=pathlib.Path(sys.argv[1]); old=O.parent.parent/'pdf'
for v in json.load(open(R/'training/tap_doc_lap/danh_muc.json',encoding='utf8'))['vanBan']:
    if v['nhom']!='A': continue
    f=O/f"{v['ma']}.pdf"
    if not f.exists():
        o=old/f"{v['ma']}.pdf"
        if o.exists(): shutil.copy(o,f)
        else:
            q=urllib.request.Request(v['pdf']['url'],headers={'User-Agent':'Mozilla/5.0'})
            f.write_bytes(urllib.request.urlopen(q,timeout=300).read())
    h=hashlib.sha256(f.read_bytes()).hexdigest()
    print(v['ma'],v['soKyHieu'],v['soTrangDung'],f.stat().st_size,'SHA khop' if h==v['pdf']['sha256'] else 'SHA LECH',flush=True)
