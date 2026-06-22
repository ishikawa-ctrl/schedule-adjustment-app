// カレンダー連携用のヘルパー関数など

import { CandidateDate, ScheduleEvent } from './types';

/**
 * Googleカレンダー登録用のURLを生成する
 * 形式: https://calendar.google.com/calendar/render?action=TEMPLATE&text=...&dates=...&details=...
 */
export function generateGoogleCalendarUrl(event: ScheduleEvent, selectedCandidate: CandidateDate): string {
  const text = encodeURIComponent(event.title);
  
  // 日付フォーマット: YYYYMMDD
  const rawDate = selectedCandidate.date.replace(/-/g, ''); // "2026-06-20" -> "20260620"
  
  // 時間フォーマット: HHMMSS (秒は00)
  const rawStart = selectedCandidate.startTime.replace(/:/g, '') + '00'; // "19:00" -> "190000"
  const rawEnd = selectedCandidate.endTime.replace(/:/g, '') + '00';     // "21:00" -> "210000"
  
  // 開始・終了日時
  const dates = `${rawDate}T${rawStart}/${rawDate}T${rawEnd}`;
  
  const currentUrl = window.location.href;
  const descriptionText = `${event.description}\n\n---\n日程調整ページ: ${currentUrl}`;
  const details = encodeURIComponent(descriptionText);
  
  // Timezoneパラメータ: ctz=Asia/Tokyo
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${text}&dates=${dates}&details=${details}&ctz=Asia/Tokyo`;
}

/**
 * 日付（YYYY-MM-DD）と曜日を日本語テキスト形式に変換する
 */
export function formatJapaneseDate(dateStr: string): string {
  try {
    const date = new Date(dateStr);
    const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
    const weekday = weekdays[date.getDay()];
    const [year, month, day] = dateStr.split('-');
    return `${parseInt(month)}月${parseInt(day)}日 (${weekday})`;
  } catch (e) {
    return dateStr;
  }
}

/**
 * 候補日程を追加する際のサジェストなどの生成ヘルパー
 */
export function getFriendlyDateTimeStr(date: string, startTime: string, endTime: string): string {
  const formattedDate = formatJapaneseDate(date);
  return `${formattedDate} ${startTime}〜${endTime}`;
}

/**
 * 日程候補のソート
 */
export function sortCandidates(candidates: CandidateDate[]): CandidateDate[] {
  return [...candidates].sort((a, b) => {
    if (a.date !== b.date) {
      return a.date.localeCompare(b.date);
    }
    return a.startTime.localeCompare(b.startTime);
  });
}
