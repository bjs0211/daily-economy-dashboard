# 일간 경제리포트 대시보드

PC에서는 깔끔한 화이트 카드형, 스마트폰(갤럭시 S25 등)에서는 2×2 카드 세로 배치로 한눈에 볼 수 있는 무료 경제 대시보드입니다.
API 키나 개인정보를 전혀 사용하지 않으므로 GitHub 공개 저장소(Public)에 안심하고 올릴 수 있습니다.

---

## 주요 기능

- **4대 핵심 지표 카드**: 코스피 · 나스닥 · 원/달러 · 미국 10년 금리 (한국식 상승=빨강 ▲, 하락=파랑 ▼)
- **쉬운 경제 용어 설명**: 각 카드의 `?` 버튼을 누르면 비전문가도 이해하기 쉬운 설명 표시
- **탭 전환형 추세 차트**: 원하는 지표 카드나 탭을 누르면 최근 거래일 흐름 그래프와 최고·최저·변동률 표시
- **핵심 뉴스 3줄 요약 & 오늘의 주요 경제 일정**: 한 화면에서 주요 이슈와 발표 시간 확인
- **다크모드 전환 & 갤럭시 S25 홈화면 앱 추가(PWA)**: 상단 버튼으로 어두운 화면 전환 가능
- **심층 브리핑 탭 & 날짜별 HTML 뷰어**: `reports/` 폴더에 날짜별 HTML 파일(예: `reports/2026-12-29.html`)을 추가하면 GitHub Actions가 자동으로 `reports/index.json` 목록을 갱신해 드롭다운에 바로 표시
- **매일 아침 자동 갱신**: GitHub Actions로 매일 오전 7시(한국시간) `data/latest.json`과 `reports/index.json` 자동 업데이트

---

## 비전문가용 GitHub Pages 무료 배포 가이드 (5분 완성)

### 1단계: GitHub 무료 저장소(폴더) 만들기
1. [GitHub](https://github.com)에 로그인합니다.
2. 오른쪽 위 `+` 버튼 → **New repository**를 클릭합니다.
3. **Repository name**에 `daily-economy-dashboard`라고 입력합니다.
4. 공개 여부는 **Public**을 선택합니다. (무료 GitHub Pages는 Public 저장소에서 바로 사용 가능)
5. 맨 아래 초록색 **Create repository** 버튼을 누릅니다.

### 2단계: 내 컴퓨터의 파일 올리기
가장 쉬운 방법(웹에서 드래그 앤 드롭):
1. 방금 만든 저장소 화면에서 **uploading an existing file** 링크를 클릭합니다.
2. `daily-economy-dashboard` 폴더 안에 있는 파일과 하위 폴더(`index.html`, `styles.css`, `app.js`, `manifest.webmanifest`, `assets`, `data`, `scripts`, `.github`, `README.md`)를 모두 드래그해서 올립니다.
3. 아래 **Commit changes** 초록색 버튼을 누릅니다.

> **참고**: `.github` 폴더가 탐색기에서 안 보이면 Windows 파일 탐색기 상단 `보기 → 표시 → 숨긴 항목`을 켜거나, 터미널에서 `git push`로 올리면 모든 파일이 한 번에 올라갑니다.

### 3단계: GitHub Pages 무료 웹사이트 주소 켜기
1. 저장소 상단 메뉴에서 **Settings(설정)** 를 클릭합니다.
2. 왼쪽 메뉴에서 **Pages**를 클릭합니다.
3. **Build and deployment → Source**는 `Deploy from a branch`로 두고, **Branch**에서 `main`과 `/ (root)`를 선택한 뒤 **Save**를 누릅니다.
4. 1~2분 정도 기다린 뒤 새로고침하면 화면 위쪽에 내 무료 주소가 나타납니다!
   - 예: `https://내깃허브아이디.github.io/daily-economy-dashboard/`

### 4단계: 매일 아침 자동 갱신(GitHub Actions) 확인하기
1. 저장소 상단 메뉴에서 **Actions**를 클릭합니다.
2. 왼쪽 목록에서 **Daily Economy Report Update**를 누릅니다.
3. 오른쪽의 **Run workflow** 버튼을 한 번 눌러 바로 테스트해 볼 수 있습니다.
4. 초록색 체크 표시가 뜨면, 앞으로 매일 아침 한국시간 오전 7시에 자동으로 최신 데이터로 바뀝니다!

### 5단계: 갤럭시 S25 홈화면에 앱처럼 추가하기
1. 갤럭시 S25에서 **삼성 인터넷** 또는 **크롬**으로 내 GitHub Pages 주소에 접속합니다.
2. 오른쪽 아래(또는 위) **메뉴(≡ / ⋮)** → **현재 페이지 추가 → 홈 화면** (크롬은 **홈 화면에 추가**)을 누릅니다.
3. 바탕화면에 `경제리포트` 앱 아이콘이 생겨, 매일 아침 아이콘만 누르면 바로 볼 수 있습니다.
