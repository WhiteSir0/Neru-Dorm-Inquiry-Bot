# Neru Dorm Inquiry Bot

기숙사 문의를 시설, 학습, 생활, 기타로 나눠 비공개 채널에서 받는 Discord 봇입니다.

## 명령어

- `/문의설정`: 안내 채널과 문의 카테고리 4개 설정
- `/도움말`: 문의 이용 방법 확인

## 실행

`.env.example`을 기준으로 환경 변수를 설정한 뒤 Docker Compose로 실행합니다.

```sh
docker compose up -d --build
```

## License

MIT
