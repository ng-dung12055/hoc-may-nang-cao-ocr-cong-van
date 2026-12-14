@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
cd /d "%~dp0"

REM ===========================================================================
REM  Khoi chay he thong quan ly cong van tren mot may moi — bam dup tep nay.
REM
REM  Script kiem tra dieu kien TRUOC khi lam gi, va khi thieu thi noi ro thieu
REM  cai gi va tai o dau. Tu chay bua roi de nguoi dung tu doan qua mot bai loi
REM  cua Docker hay npm la cach nhanh nhat de ho bo cuoc.
REM ===========================================================================

echo.
echo ============================================================
echo   HE THONG QUAN LY CONG VAN — OCR va CHU KY SO
echo ============================================================
echo.

REM ---------- 0. Chon che do OCR ----------
REM Dich vu OCR that la anh Docker khoang 5 GB (PaddleOCR + VietOCR + PyTorch),
REM lan dau dung mat rat lau va moi trang ton 30-80 giay CPU. Nguoi chi muon xem
REM LUONG NGHIEP VU thi khong can toi ngan ay — che do demo tra ve mot cong van
REM dung san de bam tiep, va noi ro tren giao dien la noi dung dung san.
set "QLCV_OCR_DEMO="
if /i "%~1"=="demo" set "QLCV_OCR_DEMO=1"
if not defined QLCV_OCR_DEMO if not defined QLCV_CHI_KIEM_TRA (
  echo   Chọn chế độ OCR:
  echo     [1] OCR THẬT  — Chạy OCR Service thật ^(anh Docker ~5 GB, nặng^)
  echo     [2] OCR DEMO  — Không chạy OCR Service, Dùng công văn dựng sẵn.
  echo.
  set /p "QLCV_CHON=  Nhập 1 hoặc 2 roi Enter ^(để trống = 1^): "
  if "!QLCV_CHON!"=="2" set "QLCV_OCR_DEMO=1"
)
REM CONG RIENG CHO CHE DO DEMO. Vite tu nhay sang cong khac khi 5173 dang ban,
REM nhung script van mo localhost:5173 — tuc mo dung ban OCR THAT dang chay, va
REM nguoi dung bam vao thay y het nhu cu roi tuong che do demo khong an. Tach cong
REM ra thi hai ban chay song song duoc, va dia chi mo len luon dung ban vua bat.
if defined QLCV_OCR_DEMO (
  set "VITE_OCR_DEMO=true"
  set "QLCV_CONG=5174"
  echo.
  echo [CHE DO DEMO] OCR tra ve noi dung dung san, khong nhan dang that.
  echo               Dung de chay thu luong nghiep vu tren may nhe.
  echo               Chay o cong 5174 de khong dung ban OCR that o 5173.
) else (
  set "VITE_OCR_DEMO="
  set "QLCV_CONG=5173"
)
echo.

REM ---------- 1. Docker ----------
where docker >nul 2>&1
if errorlevel 1 (
  echo [THIEU] Chua cai Docker Desktop.
  echo         Tai tai: https://www.docker.com/products/docker-desktop/
  echo         Cai xong mo Docker Desktop len roi chay lai tep nay.
  goto :dung_lai
)
docker info >nul 2>&1
if errorlevel 1 (
  echo [CHUA CHAY] Docker Desktop da cai nhung chua khoi dong.
  echo             Mo Docker Desktop, doi bieu tuong ca voi chuyen sang mau xanh,
  echo             roi chay lai tep nay.
  goto :dung_lai
)
echo [OK] Docker dang chay

REM ---------- 2. Node.js ----------
where node >nul 2>&1
if errorlevel 1 (
  echo [THIEU] Chua cai Node.js.
  echo         Tai ban LTS tai: https://nodejs.org/
  goto :dung_lai
)
for /f "tokens=*" %%v in ('node --version') do set NODEVER=%%v
echo [OK] Node.js !NODEVER!

REM ---------- 3. Tep cau hinh .env ----------
if not exist ".env" (
  echo [TAO] Chua co .env — dung .env.example lam mau
  copy /y ".env.example" ".env" >nul
  REM Sinh JWT_SECRET ngau nhien: gia tri mau trong .env.example ai cung biet,
  REM de nguyen thi bat ky ai cung tu ky duoc the dang nhap hop le.
  REM Dung dau ngoac nguoc (usebackq) chu khong phai nhay don: cu phap
  REM for /f in ('lenh') lay nhay don lam dau phan cach, nen moi nhay don BEN TRONG
  REM lenh lai ket thuc chuoi som. Ban dau toi ne bang cach nhan doi nhay don
  REM (''crypto''), va node nhan ve mot chuoi JavaScript sai cu phap — .env sinh ra
  REM co JWT_SECRET= RONG ma khong bao gi, API thi tu choi khoi dong voi mot cau
  REM chang lien quan. Hong im lang dung nghia.
  for /f "usebackq tokens=*" %%s in (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) do set JWTMOI=%%s
  if "!JWTMOI!"=="" (
    echo [LOI] Khong sinh duoc JWT_SECRET. Kiem tra Node.js: node --version
    goto :dung_lai
  )
  powershell -NoProfile -Command "(Get-Content '.env') -replace '^JWT_SECRET=.*', 'JWT_SECRET=!JWTMOI!' | Set-Content -Encoding utf8 '.env'"
  REM Doc lai tu chinh tep: khong tin buoc tren da ghi duoc.
  set DOKIEM=
  for /f "usebackq tokens=2 delims==" %%k in (`findstr /b "JWT_SECRET=" .env`) do set DOKIEM=%%k
  if "!DOKIEM!"=="" (
    echo [LOI] Ghi JWT_SECRET vao .env that bai.
    goto :dung_lai
  )
  echo [OK] Da tao .env voi JWT_SECRET ngau nhien
) else (
  echo [OK] Da co .env
)

REM ---------- 4. Thu vien Node ----------
if not exist "node_modules" (
  echo.
  echo [DANG CAI] Thu vien Node — lan dau mat vai phut...
  call npm install
  if errorlevel 1 (
    echo [LOI] npm install that bai. Kiem tra ket noi mang roi chay lai.
    goto :dung_lai
  )
) 
echo [OK] Thu vien Node san sang

REM ---------- 5. Database va API ----------
echo.
echo [DANG KHOI DONG] PostgreSQL va API trong Docker...
REM DUNG LAI ANH API TRUOC KHI CHAY — day la buoc quyet dinh sau moi lan git pull.
REM
REM "docker compose up -d api" KHONG dung lai anh neu anh da co. Nen sau khi tai ban
REM moi ve, ma nguon tren dia thi moi con container van chay ban CU — va vi giao dien
REM (npm run dev) luon dung ma moi, hai ben lech nhau. Do duoc tren mot may that: giao
REM dien khong con o ma xac nhan, nhung may chu van tra "Thieu ma xac nhan" nen khong
REM ai dang nhap duoc. Trieu chung nhin nhu loi giao dien, con nguyen nhan o chinh cai
REM anh khong duoc dung lai.
REM
REM Co san lop cache thi buoc nay ton chua toi mot giay khi khong co gi doi.
echo [DANG DUNG] Anh API...
docker compose build api
if errorlevel 1 (
  echo [LOI] Khong dung duoc anh API. Loi that nam ngay phia tren dong nay.
  goto :dung_lai
)

REM Goi dich ten dich vu chu khong "docker compose up -d" tran: chay tran keo theo
REM ca nhung dich vu sau ho so co profile rieng, vi du bo quet virus.
docker compose up -d postgres api
if errorlevel 1 (
  echo [LOI] Khong khoi dong duoc Docker. Xem chi tiet: docker compose logs
  goto :dung_lai
)

REM ---------- 5b. Dich vu OCR that ----------
REM CHON [1] LA PHAI CHAY THAT.
REM
REM Ban dau buoc nay khong ton tai: script chi khoi dong postgres va api de tranh
REM keo theo anh ~5GB. Nhung nguoi dung bam [1] OCR THAT chinh la de co dich vu do.
REM Bo qua no thi tuy chon [1] la mot loi hua suong — tren may da tung chay thi no
REM van len nho container cu nen khong ai thay gi, con tren MAY MOI thi khong co gi
REM ca va he thong lang le tut ve Tesseract trong trinh duyet, nhan dang xau hon
REM han ma khong bao mot cau.
REM
REM Khong dung "--build": co anh roi thi dung lai, khong dung lai tu dau moi lan mo.
if defined QLCV_OCR_DEMO goto :bo_qua_ocr
echo.
echo [DANG KHOI DONG] Dich vu OCR that ^(PaddleOCR + VietOCR^)...
REM Hoi chinh compose xem anh da dung chua, thay vi doan ten anh: ten anh sinh tu
REM TEN THU MUC du an, nen doan cung la sai ngay khi ai do tai ve voi ten khac —
REM dung la ca canh bao "lan dau mat 30 phut" cung hien sai luon.
for /f "delims=" %%I in ('docker compose images -q ocr-service 2^>nul') do set "QLCV_ANH_OCR=%%I"
if not defined QLCV_ANH_OCR (
  echo   Lan dau tren may nay: Docker phai tai va dung anh khoang 5 GB.
  echo   Viec nay co the mat 10-30 phut tuy duong truyen. Cu de cua so nay chay.
)
REM CHI KHOI DONG O DAY, KHONG DOI O DAY. Dich vu OCR nap PyTorch mat vai phut;
REM dung doi ngay thi khoa luon buoc doi API phia duoi mot cach vo ich. Bat len
REM truoc, doi API, roi moi quay lai doi OCR — hai lan doi chay chong len nhau.
REM DUNG ANH LA MOT BUOC RIENG, khong gop vao "up -d".
REM Gop lai thi khi dung anh hong, "up" tra ve loi rong khong va nguoi dung khong
REM biet hong o dau. Tach ra thi loi that cua apt hay pip hien thang ra man hinh
REM ho dang nhin. Do duoc tren mot may that: ban dung do vi apt khong tai duoc goi,
REM ma dong huong dan lai bao xem "docker compose logs ocr-service" — cho do khong
REM co gi ca, vi ANH CHUA DUNG XONG thi lam gi da co container de sinh log.
set "QLCV_OCR_BAT="
docker compose build ocr-service
if errorlevel 1 goto :ocr_dung_hong
docker compose up -d ocr-service
if errorlevel 1 goto :ocr_chay_hong
set "QLCV_OCR_BAT=1"
goto :bo_qua_ocr

:ocr_dung_hong
echo.
echo [CANH BAO] Khong dung duoc anh Docker cho dich vu OCR that.
echo            Loi that nam ngay phia tren dong nay.
echo.
echo            Neu thay nhieu dong "Tried to start delayed item deb.debian.org"
echo            thi la may khong tai duoc goi he thong. Thu:
echo              - Doi mang khac ^(4G dien thoai chang han^) roi chay lai
echo              - Hoac dat DNS cho Docker: Docker Desktop ^> Settings ^> Docker Engine
echo                them  "dns": ["8.8.8.8", "1.1.1.1"]  roi Apply ^& restart
echo.
echo            He thong van chay duoc. Trong luc do OCR dung Tesseract trong trinh
echo            duyet — do chinh xac thap hon han PaddleOCR + VietOCR.
goto :bo_qua_ocr

:ocr_chay_hong
echo [CANH BAO] Da dung xong anh nhung khong khoi dong duoc dich vu OCR.
echo            Xem loi: docker compose logs ocr-service
echo            He thong van chay, tam thoi OCR bang Tesseract trong trinh duyet.

:bo_qua_ocr

REM CHO BANG ping CHU KHONG timeout.exe.
REM timeout.exe chet ngay voi loi Input redirection is not supported khi stdin bi
REM chuyen huong, tuc la moi lan script duoc goi tu mot cong cu khac, tu CI, hay tu
REM mot cua so ghi log. Khi do vong cho quay khong nghi va cham tran chi sau vai
REM giay, roi bao khong len sau 120 giay - mot cau sai su that dan nguoi doc di tim
REM loi o Docker trong khi loi nam o chinh vong cho. ping -n 3 doi 2 giay va chay
REM duoc trong moi truong hop.

echo [DANG DOI] API san sang...
set /a DEM=0
:cho_api
"%SystemRoot%\System32\curl.exe" -sf http://localhost:4000/health >nul 2>&1
if not errorlevel 1 goto :api_xong
set /a DEM+=1
if !DEM! GEQ 60 (
  echo [LOI] API khong len sau 120 giay. Xem loi: docker compose logs api
  goto :dung_lai
)
"%SystemRoot%\System32\ping.exe" -n 3 127.0.0.1 >nul
goto :cho_api
:api_xong
echo [OK] API san sang tai http://localhost:4000

REM ---------- 5c. Doi dich vu OCR nap xong mo hinh ----------
if not defined QLCV_OCR_BAT goto :xong_cho_ocr
echo [DANG DOI] Dich vu OCR nap mo hinh — lan dau mat 1-3 phut...
set /a DEMOCR=0
:cho_ocr
"%SystemRoot%\System32\curl.exe" -sf http://localhost:8000/health >nul 2>&1
if not errorlevel 1 goto :ocr_san_sang
set /a DEMOCR+=1
if !DEMOCR! GEQ 150 goto :ocr_cham
"%SystemRoot%\System32\ping.exe" -n 3 127.0.0.1 >nul
goto :cho_ocr

:ocr_san_sang
echo [OK] Dich vu OCR that san sang tai http://localhost:8000
goto :xong_cho_ocr

:ocr_cham
echo [CANH BAO] Dich vu OCR chua san sang sau 5 phut.
echo            Giao dien van mo duoc, nhung phan OCR se hien "Chua chay" va tam
echo            dung Tesseract trong trinh duyet — do chinh xac thap hon han.
echo            Xem loi: docker compose logs ocr-service

:xong_cho_ocr

if defined QLCV_CHI_KIEM_TRA (
  echo.
  echo [KIEM TRA XONG] Bo qua buoc mo giao dien.
  exit /b 0
)

REM ---------- 6. Giao dien ----------
echo.
echo ============================================================
echo   Dang mo giao dien tai http://localhost:%QLCV_CONG%
echo.
echo   Dang nhap: bam "Tai khoan demo — dang nhap nhanh"
if defined QLCV_OCR_DEMO echo   OCR dang o CHE DO DEMO — noi dung dung san, khong nhan dang that.
echo   Dong cua so nay hoac Ctrl+C de tat.
echo ============================================================
echo.
start "" http://localhost:%QLCV_CONG%
REM --strictPort: hong thi bao thang thay vi lang le nhay sang cong khac, roi dia
REM chi vua mo lai tro toi mot ban khac han.
call npm run dev -- --port %QLCV_CONG% --strictPort

:dung_lai
echo.
pause
