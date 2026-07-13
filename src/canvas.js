import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createCanvas, Image } from 'canvas';

const categories = [
  ['시설', '고장 · 시설 이용'],
  ['학습', '학습실 · 학습 영상'],
  ['생활', '기숙사 생활'],
  ['기타', '그 외 문의'],
];

const neru = new Image();
neru.src = readFileSync(fileURLToPath(new URL('../assets/neru.png', import.meta.url)));

export function renderGuideCanvas() {
  const canvas = createCanvas(1200, 675);
  const context = canvas.getContext('2d');
  context.fillStyle = '#fffef8';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = '#eadf9f';
  context.lineWidth = 1;
  for (let x = 0; x <= canvas.width; x += 48) {
    context.beginPath(); context.moveTo(x, 0); context.lineTo(x, canvas.height); context.stroke();
  }
  for (let y = 0; y <= canvas.height; y += 48) {
    context.beginPath(); context.moveTo(0, y); context.lineTo(canvas.width, y); context.stroke();
  }

  context.fillStyle = '#1c1b19';
  context.fillRect(50, 42, 1100, 76);
  context.fillStyle = '#f6d640';
  context.font = '700 28px "Noto Sans CJK KR", sans-serif';
  context.fillText('NERU / DORM INQUIRY', 82, 91);

  context.fillStyle = '#1c1b19';
  context.font = '800 60px "Noto Sans CJK KR", sans-serif';
  context.fillText('문의 남겨주세요.', 72, 207);
  context.font = '500 27px "Noto Sans CJK KR", sans-serif';
  context.fillStyle = '#625e50';
  context.fillText('아래에서 종류를 골라주세요.', 75, 252);
  context.fillStyle = '#1c1b19';
  context.font = '800 22px "Noto Sans CJK KR", sans-serif';
  context.fillText('시설 · 학습 · 생활 · 기타', 75, 326);

  context.fillStyle = '#f6d640';
  context.fillRect(834, 142, 292, 205);
  context.strokeStyle = '#1c1b19';
  context.lineWidth = 4;
  context.strokeRect(834, 142, 292, 205);
  context.save();
  context.beginPath();
  context.rect(891, 156, 177, 177);
  context.clip();
  context.drawImage(neru, 891, 156, 177, 177);
  context.restore();

  categories.forEach(([title, detail], index) => {
    const x = 72 + index * 267;
    context.fillStyle = index % 2 ? '#fff7c6' : '#f6d640';
    context.fillRect(x, 365, 235, 155);
    context.strokeStyle = '#1c1b19';
    context.lineWidth = 4;
    context.strokeRect(x, 365, 235, 155);
    context.fillStyle = '#1c1b19';
    context.font = '900 37px "Noto Sans CJK KR", sans-serif';
    context.fillText(title, x + 22, 425);
    context.font = '500 20px "Noto Sans CJK KR", sans-serif';
    context.fillText(detail, x + 22, 471);
    context.fillRect(x + 22, 494, 48, 5);
  });

  context.fillStyle = '#1c1b19';
  context.fillRect(72, 575, 1057, 3);
  context.font = '600 22px "Noto Sans CJK KR", sans-serif';
  context.fillText('문의 내용은 비공개 채널에서 확인해요.', 72, 622);
  context.fillStyle = '#f6d640';
  context.fillRect(1028, 590, 101, 52);
  context.fillStyle = '#1c1b19';
  context.font = '900 25px sans-serif';
  context.textAlign = 'center';
  context.fillText('NERU', 1078, 625);
  return canvas.toBuffer('image/png');
}
