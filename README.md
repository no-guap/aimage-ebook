# AIMAGE — Photography and Camera

제공된 인쇄 원고를 실제 책처럼 넘겨 읽는 정적 디지털 매거진입니다. 서버·API 키·빌드 과정 없이 동작합니다.

공개 열람 주소: https://no-guap.github.io/aimage-ebook/

저장소: https://github.com/no-guap/aimage-ebook

접속 QR PNG: [AIMAGE-QR.png](AIMAGE-QR.png)

## 로컬 실행

이 폴더에서 다음 명령을 실행하고 표시된 주소로 접속하세요. `index.html`을 파일로 직접 여는 대신 HTTP로 실행해야 합니다.

```sh
python3 -m http.server 4173
```

현재 작업 환경 미리보기: http://127.0.0.1:4173/aimage-ebook/

## 열람

- 표지로 바로 시작합니다. 마지막 위치는 자동 저장되며, 재접속할 때 `이어서 보기`로 복원합니다.
- 모바일을 포함해 모든 화면에서 양면 펼침을 기본으로 시작합니다. 필요하면 `단면 보기`로 전환할 수 있으며, `양면 보기`로 다시 돌아옵니다.
- 모서리 클릭·드래그, 터치 스와이프, 이전·다음 버튼, 키보드 좌우 방향키를 지원합니다. 하단 선을 움직여 원하는 페이지로 바로 이동합니다.
- 돋보기에서 고해상도 확대 보기를 엽니다. `+` / `−`, 휠, 핀치, 두 번 탭으로 배율을 바꾸고 드래그로 이동합니다. 확대 중에는 책장이 넘어가지 않습니다. Esc 또는 닫기로 복귀합니다.
- 상단 인스타그램 아이콘은 https://www.instagram.com/aimage_magazine/ 을 새 창으로 엽니다.
- 전체화면 API를 지원하는 브라우저에만 전체화면 버튼을 표시합니다.
- 라이브러리 실행 실패 또는 `prefers-reduced-motion: reduce` 환경에서는 애니메이션 없이 같은 이미지와 조작 버튼으로 열람합니다.

## 인쇄 원고 조립

내지 PDF는 19장: 단면 2장과 펼침면 17장입니다. 앞·뒷표지 PDF는 인쇄 표시가 포함된 펼침면 1장입니다.

- PDF의 TrimBox를 사용해 도련과 인쇄 표시를 제거합니다.
- 표지 PDF 오른쪽 반을 앞표지, 왼쪽 반을 뒷표지로 사용합니다.
- 내지 펼침면은 가운데에서 좌·우 순서로 분리합니다. 원본의 이미지, 글자, 조판과 각 면의 비율을 유지합니다.
- 현재 구성은 **총 40면**입니다. 앞표지 → 앞표지 안쪽 빈 면(왼쪽) + 원본 내지 1p 빈 면(오른쪽) → 원본 목차와 나머지 내지 17개 펼침 → 크레딧(왼쪽) + 뒤표지 안쪽 빈 면(오른쪽) → 뒷표지 순서입니다.
- 원본 빈 첫 장 자체를 내지 1p로 보존해 오른쪽에 놓았습니다. **기존 인쇄 원고의 모든 펼침 짝과 인쇄된 페이지 번호를 그대로 유지합니다.** 화면 하단 번호는 표지와 안쪽 면을 포함한 디지털 책의 전체 면 순서입니다. 첫 펼침 아래에 `내지 1p · 원본의 빈 면 (오른쪽)`을 표시합니다.
- 변환 기본값은 `--first-inner original-blank`입니다. 목차 첫 면을 오른쪽에 놓는 대체 구성은 `--first-inner contents`이며 총 38면으로 만들어지지만 현재 요청에는 사용하지 않습니다.

## PDF 교체·재변환

원본 PDF는 이 폴더 밖에 보관하세요. Python 3과 다음 패키지는 변환할 때만 필요합니다.

```sh
python3 -m venv .venv
.venv/bin/pip install -r scripts/requirements.txt
.venv/bin/python scripts/convert_pdf.py \
  --interior /path/to/interior.pdf \
  --cover /path/to/cover.pdf \
  --first-inner original-blank
```

기본 페이지는 긴 변 약 1800px, WebP quality 89, 확대 페이지는 약 2800px, quality 92입니다. 벡터 글자는 해당 해상도로 다시 렌더링하며 사진의 원래 세부 정보를 새로 만들어내지 않습니다. `assets/pages`, `assets/pages-hd`, `pages.json`을 생성합니다. PDF 구성이 단면/양면 혼합 방식에서 달라지면 변환 스크립트의 분리 기준을 검토하세요.

기본 이미지 전체는 약 8MB, 확대 이미지는 약 22MB입니다. 표지와 인접 면을 먼저 읽고 나머지 기본 면을 순차적으로 읽습니다. 데이터 절약 모드에서는 전체 순차 로드를 생략합니다. 고해상도는 확대할 때 현재 면만 요청합니다. 페이지 이미지와 라이브러리는 사이트 내부에 포함되어 런타임 외부 CDN 의존성이 없습니다.

## GitHub Pages 배포

사용자의 공개 배포 승인에 따라 `no-guap/aimage-ebook` 공개 저장소를 생성하고 GitHub Pages를 활성화했습니다. 저장소 관리·쓰기 권한을 확인했으며, GitHub Actions 배포가 성공했습니다. 아래 절차는 새 저장소에 복제하거나 다시 설정할 때 사용합니다.

1. 승인된 GitHub 계정으로 `aimage-ebook` 저장소를 생성합니다.
2. 이 폴더 내용을 `main` 브랜치에 올립니다.
3. 저장소 Settings → Pages → Source에서 **GitHub Actions**를 선택합니다.
4. `.github/workflows/pages.yml`이 공개용 파일만 모아 배포합니다. Actions를 다시 실행할 수도 있습니다.
5. 실제 HTTPS 주소에서 로딩과 터치를 확인한 뒤, 그 주소로 PNG·SVG QR을 만듭니다.

리소스 경로는 모두 상대 경로여서 `/aimage-ebook/` 같은 프로젝트 하위 경로를 지원합니다. 원본 PDF·개인 인증 파일은 공개 산출물에 없으며 `.gitignore`에서도 제외합니다. GitHub 토큰이나 비밀 값은 필요하지 않습니다. GitHub Actions는 플랫폼의 단기 `GITHUB_TOKEN`을 사용합니다.

## 라이선스와 검증

StPageFlip(`page-flip`) 2.0.7은 MIT 라이선스로 내부 배포합니다. `vendor/README.md`와 `vendor/LICENSE.page-flip`을 참고하세요. 사진·글·로고의 저작권은 원저작자에게 있으며 라이브러리의 MIT 라이선스에 포함되지 않습니다.

브라우저 검증 범위와 제한은 `QA.md`에 기록합니다. 공개 URL과 QR 검증 결과는 `QA.md`에 기록합니다.
