# git-match

GitHub 계정으로 만나는 소개팅 서비스입니다. GitHub으로 로그인하면 사용 언어와 레포를 가져와 소개 카드를 만들고, 서로 좋아요를 누른 두 사람은 매칭되어 대화할 수 있습니다.

## 화면

### 카드

상대의 언어 비율, 대표 프로젝트, 관심사를 보여 주고 나와 겹치는 항목에는 `공통` 표시가 붙습니다.

![카드](docs/screenshots/cards.png)

### 매칭

![매칭 목록](docs/screenshots/matches.png)

### 대화

![대화](docs/screenshots/chat.png)

### 로그인 · 온보딩 · 프로필

| 로그인                                | 온보딩                                     |
| ------------------------------------- | ------------------------------------------ |
| ![로그인](docs/screenshots/login.png) | ![온보딩](docs/screenshots/onboarding.png) |

| 프로필 (기본 정보)                                | 프로필 (대표 프로젝트 · 관심사 · GitHub)                     |
| ------------------------------------------------- | ------------------------------------------------------------ |
| ![프로필 기본 정보](docs/screenshots/profile.png) | ![프로필 대표 프로젝트](docs/screenshots/profile-github.png) |

## 주요 기능

- **GitHub 로그인**: 로그인 수단은 GitHub OAuth 하나입니다. 인증은 쿠키에 담은 JWT로 하며, access 토큰은 15분, refresh 토큰은 14일이고 갱신할 때마다 교체합니다. 이미 교체된 refresh 토큰이 다시 쓰이면 탈취로 보고 세션을 끊습니다.
- **GitHub 동기화**: 로그인할 때와 매일 새벽 4시에 내 공개 레포와 언어 비율을 가져옵니다. 가져온 레포 가운데 최대 6개를 프로필에서 대표 프로젝트로 고릅니다. GitHub 토큰은 AES-256-GCM으로 암호화해 저장합니다.
- **카드 피드**: 성별, 나이, 지역 조건이 서로 맞는 사람만 보여 줍니다. 공통 관심사 3점, 공통 언어 2점, 같은 지역 1점으로 점수를 매겨 높은 순으로 정렬합니다. 이미 반응했거나 차단한 사람은 나오지 않습니다.
- **좋아요 · 매칭**: 카드에 좋아요 또는 패스를 남기고, 서로 좋아요를 누르면 매칭됩니다.
- **대화**: 매칭된 상대와 socket.io로 실시간 대화를 하고, 읽지 않은 메시지 수와 읽음 여부를 보여 줍니다.
- **차단 · 신고**: 차단한 상대와는 카드와 매칭이 모두 끊깁니다. 신고하면 자동으로 차단됩니다.
- **운영 도구**: 요청 제한(전체 분당 100회, `/api/auth` 분당 10회), Swagger 문서, 시드 데이터, 개발용 로그인을 제공합니다.

## 기술 스택

| 영역       | 사용 기술                                                                     |
| ---------- | ----------------------------------------------------------------------------- |
| 서버       | NestJS 12, TypeORM, MySQL 8, socket.io, class-validator, Swagger              |
| 클라이언트 | React 19, Vite, Mantine 9, TanStack Query, React Router, React Hook Form, zod |
| 테스트     | Jest(서버 단위 · e2e), Vitest + Testing Library + MSW(클라이언트)             |
| 공통       | TypeScript, Yarn 4 워크스페이스, Biome                                        |

## 폴더 구조

```
apps/
  server/                 NestJS 서버
    src/
      auth/               GitHub OAuth, JWT 쿠키, refresh 토큰
      github/             GitHub 동기화
      users/              내 정보, 프로필, 대표 프로젝트, 관심사
      interests/          관심사 목록
      cards/              카드 피드와 점수 계산
      reactions/          좋아요 · 패스
      matches/            매칭
      chat/               메시지 REST API와 socket.io 게이트웨이
      blocks/ reports/    차단 · 신고
      ops/                요청 제한, Swagger, 재동기화, 시드, 개발용 로그인
      database/           엔티티와 마이그레이션
      common/ config/     공통 유틸과 환경 변수
    test/                 e2e 테스트
  client/                 React 클라이언트
    src/
      app/                라우팅, 레이아웃, 프로바이더
      features/           auth, onboarding, cards, matches, chat, blocks, profile
      components/         여러 화면이 함께 쓰는 컴포넌트
      lib/                API 클라이언트와 공통 타입
      test/               테스트 설정과 픽스처
```
