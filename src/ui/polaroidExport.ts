import type { SavedReplayRecord } from './replayStorage';
import { PAPER_PALETTE } from '../render/palette';

/**
 * 绘制纸艺拍立得战果纪念卡并导出 PNG Data URL（遵守零 #000000 暖墨棕规范）。
 */
export function renderPolaroidCardDataUrl(
  record: Pick<
    SavedReplayRecord,
    'mapName' | 'days' | 'rank' | 'totalScore' | 'winner' | 'winReason' | 'commands' | 'savedAt'
  >,
  snapshotCanvas?: HTMLCanvasElement | null
): string | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 860;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return null;
  }

  // 拍立得暖白卡纸底板
  ctx.fillStyle = PAPER_PALETTE.cream;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // 外框压痕
  ctx.strokeStyle = PAPER_PALETTE.ink;
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);

  // 相片窗口
  const photoX = 44;
  const photoY = 44;
  const photoW = 632;
  const photoH = 540;
  ctx.fillStyle = PAPER_PALETTE.deskWood;
  ctx.fillRect(photoX, photoY, photoW, photoH);

  if (snapshotCanvas && snapshotCanvas.width > 0 && snapshotCanvas.height > 0) {
    try {
      const srcAspect = snapshotCanvas.width / snapshotCanvas.height;
      const dstAspect = photoW / photoH;
      let sx = 0;
      let sy = 0;
      let sw = snapshotCanvas.width;
      let sh = snapshotCanvas.height;
      if (srcAspect > dstAspect) {
        sw = Math.round(snapshotCanvas.height * dstAspect);
        sx = Math.round((snapshotCanvas.width - sw) * 0.5);
      } else {
        sh = Math.round(snapshotCanvas.width / dstAspect);
        sy = Math.round((snapshotCanvas.height - sh) * 0.5);
      }
      ctx.drawImage(snapshotCanvas, sx, sy, sw, sh, photoX, photoY, photoW, photoH);
    } catch {
      // 跨域或 WebGL 未开启 preserveDrawingBuffer 时降级为纸艺徽章画幅
    }
  }

  ctx.strokeStyle = PAPER_PALETTE.ink;
  ctx.lineWidth = 4;
  ctx.strokeRect(photoX, photoY, photoW, photoH);

  // 左下角标题与战报摘要
  ctx.fillStyle = PAPER_PALETTE.ink;
  ctx.font = 'bold 34px "Noto Serif SC", Georgia, serif';
  ctx.fillText(`《折页战记》· ${record.mapName}`, 48, 650);

  ctx.fillStyle = '#5c493d';
  ctx.font = '600 22px system-ui, sans-serif';
  const dateStr = new Date(record.savedAt).toISOString().slice(0, 10);
  ctx.fillText(
    `第 ${record.days} 天结案 · 共 ${record.commands.length} 步指令 · ${dateStr}`,
    48,
    700
  );
  ctx.fillText(
    `总评 ${record.totalScore} / 300 · ${record.winner === 0 ? '我方胜利' : '敌方胜利'}`,
    48,
    742
  );

  // 右下角朱砂火漆评级印章
  const cx = 602;
  const cy = 708;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.14);
  ctx.beginPath();
  ctx.arc(0, 0, 58, 0, Math.PI * 2);
  ctx.fillStyle = record.rank === 'S' ? '#c2871f' : '#b8342a';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = PAPER_PALETTE.cream;
  ctx.stroke();
  ctx.fillStyle = PAPER_PALETTE.cream;
  ctx.font = 'bold 62px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(record.rank, 0, 4);
  ctx.restore();

  return canvas.toDataURL('image/png');
}

export function downloadPolaroidCard(
  record: SavedReplayRecord,
  snapshotCanvas?: HTMLCanvasElement | null
): boolean {
  const url = renderPolaroidCardDataUrl(record, snapshotCanvas);
  if (!url) return false;
  const a = document.createElement('a');
  a.href = url;
  a.download = `foldout-tactics-${record.mapId}-d${record.days}-${record.rank}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return true;
}
