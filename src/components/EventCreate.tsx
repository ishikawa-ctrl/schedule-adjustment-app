import React, { useState } from 'react';
import { Calendar, Clock, Plus, Trash2, CalendarCheck, ArrowRight, Info, ChevronLeft, ChevronRight } from 'lucide-react';
import { CandidateDate } from '../types';
import { formatJapaneseDate, getFriendlyDateTimeStr, sortCandidates } from '../utils';

interface EventCreateProps {
  onCreateEvent: (title: string, description: string, candidates: Omit<CandidateDate, 'id'>[]) => Promise<void>;
  isLoading: boolean;
}

export default function EventCreate({ onCreateEvent, isLoading }: EventCreateProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [candidates, setCandidates] = useState<Omit<CandidateDate, 'id'>[]>([]);

  // 入力モード: 'week' (週間タイムテーブルポチポチ) or 'month' (月間カレンダーから選択) or 'text' (テキスト一括・AI自動解析)
  const [inputMode, setInputMode] = useState<'week' | 'month' | 'text'>('week');
  const [bulkText, setBulkText] = useState('');

  const [parseSuccessCount, setParseSuccessCount] = useState<number | null>(null);

  // カレンダー・手動1件追加用の設定
  const [currentDate, setCurrentDate] = useState(() => {
    const today = new Date();
    return today.toISOString().split('T')[0]; // "YYYY-MM-DD"
  });
  const [startTime, setStartTime] = useState('19:00');
  const [endTime, setEndTime] = useState('21:00');

  // ポチポチ月カレンダー用の管理月
  const [calendarMonth, setCalendarMonth] = useState(() => new Date());

  // 1週間タイムテーブル設定用状態
  const [weekStartDate, setWeekStartDate] = useState(() => {
    const d = new Date();
    const day = d.getDay(); // 0 (日) ~ 6 (土)
    d.setDate(d.getDate() - day); // 今週の日曜日をセット
    return d;
  });
  const [weekSlotDuration, setWeekSlotDuration] = useState<30 | 60 | 120>(60); // 30分, 1時間, 2時間スロット
  const [startHour, setStartHour] = useState<number>(8); // 8:00
  const [endHour, setEndHour] = useState<number>(22); // 22:00

  // イベント名用のクイック「【】」分類タグ （ユーザーのご指摘により「【打合せ】」を除外）
  const QUICK_TAGS = ['【会議】', '【面談】', '【セミナー】', '【イベント】', '【飲み会】', '【勉強会】', '【面接】'];

  // クイック時間プリセット（手動追加用）
  const TIME_PRESETS = [
    { label: '午前 (10:00〜12:00)', start: '10:00', end: '12:00' },
    { label: '午後 (13:00〜15:00)', start: '13:00', end: '15:00' },
    { label: '夜間 (19:00〜21:00)', start: '19:00', end: '21:00' },
  ];

  // イベント名にタグを付加
  const handleApplyTag = (tag: string) => {
    const bracketRegex = /^【[^】]+】\s*/;
    if (title === '') {
      setTitle(`${tag} `);
    } else if (bracketRegex.test(title)) {
      setTitle(prev => prev.replace(bracketRegex, `${tag} `));
    } else {
      setTitle(prev => `${tag} ${prev}`);
    }
  };

  // 単一の日程候補を追加 (手動操作用)
  const handleAddCandidate = () => {
    if (!currentDate) return;

    const isDuplicate = candidates.some(
      (c) => c.date === currentDate && c.startTime === startTime && c.endTime === endTime
    );

    if (isDuplicate) {
      alert('その日時はすでに候補に追加されています。');
      return;
    }

    const dateTimeStr = getFriendlyDateTimeStr(currentDate, startTime, endTime);
    const newCandidate = {
      dateTimeStr,
      date: currentDate,
      startTime,
      endTime,
    };

    setCandidates(prev => sortCandidates([...prev, newCandidate]));
    setParseSuccessCount(null);
  };

  // 1週間分の日付配列（基準日 weekStartDate から7日間分）
  const getWeekDays = (start: Date) => {
    const days: { date: Date; formatted: string; label: string; weekdayJa: string }[] = [];
    const weekdaysJa = ['日', '月', '火', '水', '木', '金', '土'];
    
    for (let i = 0; i < 7; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const formatted = `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, '0')}-${d.getDate().toString().padStart(2, '0')}`;
      const label = `${d.getMonth() + 1}/${d.getDate()}`;
      days.push({
        date: d,
        formatted,
        label,
        weekdayJa: weekdaysJa[d.getDay()],
      });
    }
    return days;
  };

  const handlePrevWeek = () => {
    setWeekStartDate(prev => new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() - 7));
  };

  const handleNextWeek = () => {
    setWeekStartDate(prev => new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + 7));
  };

  const handleCurrentWeek = () => {
    const d = new Date();
    const day = d.getDay();
    d.setDate(d.getDate() - day);
    setWeekStartDate(d);
  };

  // WeekView内の特定スロット（日付 × 開始時間〜終了時間）をトグルする
  const handleToggleWeekSlot = (dateYmd: string, startH: number, startM: number, durationMin: number) => {
    // HH:MM フォーマットに整形
    const formatTime = (h: number, m: number) => {
      return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
    };

    const sTime = formatTime(startH, startM);
    
    // 終了時間を算出
    let endH = startH;
    let endM = startM + durationMin;
    if (endM >= 60) {
      endH += Math.floor(endM / 60);
      endM = endM % 60;
    }
    const eTime = formatTime(endH, endM);

    const isDuplicate = candidates.some(
      (c) => c.date === dateYmd && c.startTime === sTime && c.endTime === eTime
    );

    if (isDuplicate) {
      // 登録があれば解除
      setCandidates(prev => prev.filter(
        (c) => !(c.date === dateYmd && c.startTime === sTime && c.endTime === eTime)
      ));
    } else {
      // 登録がなければ追加
      const dateTimeStr = getFriendlyDateTimeStr(dateYmd, sTime, eTime);
      const newCandidate = {
        dateTimeStr,
        date: dateYmd,
        startTime: sTime,
        endTime: eTime,
      };
      setCandidates(prev => sortCandidates([...prev, newCandidate]));
    }
    setParseSuccessCount(null);
  };

  // 月カレンダー内のセルポチポチ
  const handleToggleDateMonth = (dateYmd: string) => {
    const isDuplicate = candidates.some(
      (c) => c.date === dateYmd && c.startTime === startTime && c.endTime === endTime
    );

    if (isDuplicate) {
      setCandidates(prev => prev.filter(
        (c) => !(c.date === dateYmd && c.startTime === startTime && c.endTime === endTime)
      ));
    } else {
      const dateTimeStr = getFriendlyDateTimeStr(dateYmd, startTime, endTime);
      const newCandidate = {
        dateTimeStr,
        date: dateYmd,
        startTime,
        endTime,
      };
      setCandidates(prev => sortCandidates([...prev, newCandidate]));
    }
    setParseSuccessCount(null);
  };

  // 月間カレンダーのマトリクス
  const getDaysInMonth = (calendarDate: Date) => {
    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = firstDay.getDay();
    const days: { date: Date; isCurrentMonth: boolean; formatted: string }[] = [];

    const prevMonthLast = new Date(year, month, 0).getDate();
    for (let i = startOffset - 1; i >= 0; i--) {
      const d = new Date(year, month - 1, prevMonthLast - i);
      days.push({
        date: d,
        isCurrentMonth: false,
        formatted: `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, '0')}-${d.getDate().toString().padStart(2, '0')}`
      });
    }

    const totalDays = new Date(year, month + 1, 0).getDate();
    for (let i = 1; i <= totalDays; i++) {
      const d = new Date(year, month, i);
      days.push({
        date: d,
        isCurrentMonth: true,
        formatted: `${year}-${(month + 1).toString().padStart(2, '0')}-${i.toString().padStart(2, '0')}`
      });
    }

    const totalCells = Math.ceil(days.length / 7) * 7;
    const nextPadding = totalCells - days.length;
    for (let i = 1; i <= nextPadding; i++) {
      const d = new Date(year, month + 1, i);
      days.push({
        date: d,
        isCurrentMonth: false,
        formatted: `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, '0')}-${i.toString().padStart(2, '0')}`
      });
    }

    return days;
  };

  const handlePrevMonth = () => {
    setCalendarMonth(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setCalendarMonth(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  // 通常パース（正規表現による簡易登録）
  const handleBulkAdd = () => {
    if (!bulkText.trim()) return;
    setParseError(null);
    setParseSuccessCount(null);

    const lines = bulkText.split('\n').map((l) => l.trim()).filter((l) => l.length > 0);
    const newCandidates: Omit<CandidateDate, 'id'>[] = [];
    const todayStr = new Date().toISOString().split('T')[0];

    lines.forEach((line) => {
      let date = todayStr;
      let start = '19:00';
      let end = '21:00';

      const dateMatch = line.match(/(\d{4})?[-\/\.]?(\d{1,2})[-\/\.]?(\d{1,2})/);
      if (dateMatch) {
         const y = dateMatch[1] || new Date().getFullYear().toString();
         const m = dateMatch[2].padStart(2, '0');
         const d = dateMatch[3].padStart(2, '0');
         date = `${y}-${m}-${d}`;
      }

      const timeMatch = line.match(/(\d{1,2}):(\d{2})\s*[-〜~]\s*(\d{1,2}):(\d{2})/);
      if (timeMatch) {
        start = `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}`;
        end = `${timeMatch[3].padStart(2, '0')}:${timeMatch[4]}`;
      } else {
        const singleTimeMatch = line.match(/(\d{1,2}):(\d{2})/);
        if (singleTimeMatch) {
          start = `${singleTimeMatch[1].padStart(2, '0')}:${singleTimeMatch[2]}`;
          const h = parseInt(singleTimeMatch[1]) + 2;
          end = `${h.toString().padStart(2, '0')}:${singleTimeMatch[2]}`;
        }
      }

      newCandidates.push({
        dateTimeStr: line,
        date,
        startTime: start,
        endTime: end,
      });
    });

    let added = 0;
    setCandidates(prev => {
      const merged = [...prev];
      newCandidates.forEach((c) => {
        const isDuplicate = merged.some(
          (item) => item.date === c.date && item.startTime === c.startTime && item.endTime === c.endTime
        );
        if (!isDuplicate) {
          merged.push(c);
          added++;
        }
      });
      setParseSuccessCount(added);
      return sortCandidates(merged);
    });

    setBulkText('');
    setInputMode('week');
  };

  const handleRemoveCandidate = (index: number) => {
    setCandidates((prev) => prev.filter((_, i) => i !== index));
    setParseSuccessCount(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      alert('イベント名を入力してください。');
      return;
    }
    if (candidates.length === 0) {
      alert('候補日程を1つ以上追加してください。');
      return;
    }
    onCreateEvent(title, description, candidates);
  };

  // 【WeekView】イケててすばらしく直感的な週カレンダーポチポチUI 
  const renderWeekView = () => {
    const days = getWeekDays(weekStartDate);
    
    // スロットの行を生成
    // 例：startHourからendHourまで、weekSlotDuration のステップ
    const slots: { label: string; startH: number; startM: number }[] = [];
    for (let h = startHour; h < endHour; h++) {
      if (weekSlotDuration === 30) {
        slots.push({ label: `${h}:00〜${h}:30`, startH: h, startM: 0 });
        slots.push({ label: `${h}:30〜${h + 1}:00`, startH: h, startM: 30 });
      } else if (weekSlotDuration === 60) {
        slots.push({ label: `${h}:00〜${h + 1}:00`, startH: h, startM: 0 });
      } else if (weekSlotDuration === 120) {
        if (h % 2 === 0) {
          slots.push({ label: `${h}:00〜${h + 2}:00`, startH: h, startM: 0 });
        }
      }
    }

    return (
      <div className="bg-gray-50 border border-gray-200 p-3 rounded-md space-y-3.5">
        
        {/* コントロールヘッダー */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-gray-200">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlePrevWeek}
              className="p-1 px-1.5 hover:bg-gray-200 border border-gray-300 rounded text-gray-700 bg-white transition text-xs font-bold flex items-center gap-0.5 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              前週
            </button>
            <button
              type="button"
              onClick={handleCurrentWeek}
              className="p-1 px-2.5 hover:bg-gray-200 border border-gray-300 rounded text-gray-700 bg-white transition text-xs font-bold cursor-pointer"
            >
              今週
            </button>
            <button
              type="button"
              onClick={handleNextWeek}
              className="p-1 px-1.5 hover:bg-gray-200 border border-gray-300 rounded text-gray-700 bg-white transition text-xs font-bold flex items-center gap-0.5 cursor-pointer"
            >
              次週
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <span className="text-[11px] font-bold text-gray-800 ml-2">
              {weekStartDate.getFullYear()}年 {weekStartDate.getMonth() + 1}月
            </span>
          </div>

          {/* スロット時間幅 & 表示範囲指定 */}
          <div className="flex items-center gap-2 text-[11px]">
            <div className="flex items-center gap-1">
              <span className="text-gray-500 font-bold whitespace-nowrap">1枠の長さ:</span>
              <select
                value={weekSlotDuration}
                onChange={(e) => setWeekSlotDuration(Number(e.target.value) as 30 | 60 | 120)}
                className="bg-white border border-gray-400 rounded px-1.5 py-0.5 font-bold text-gray-800 text-[11px]"
              >
                <option value={30}>30分間</option>
                <option value={60}>1時間</option>
                <option value={120}>2時間</option>
              </select>
            </div>

            <div className="flex items-center gap-1">
              <span className="text-gray-500 font-bold whitespace-nowrap font-sans">時間帯:</span>
              <select
                value={startHour}
                onChange={(e) => setStartHour(Number(e.target.value))}
                className="bg-white border border-gray-400 rounded px-1 py-0.5 font-bold text-gray-800 text-[11px]"
              >
                {Array.from({ length: 24 }, (_, i) => i).map(h => (
                  <option key={h} value={h}>{h}:00</option>
                ))}
              </select>
              <span>〜</span>
              <select
                value={endHour}
                onChange={(e) => setEndHour(Number(e.target.value))}
                className="bg-white border border-gray-400 rounded px-1 py-0.5 font-bold text-gray-800 text-[11px]"
              >
                {Array.from({ length: 24 }, (_, i) => i + 1).map(h => (
                  <option key={h} value={h}>{h}:00</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* 週カレンダーグリッド案内 */}
        <div>
          <p className="text-[10px] text-indigo-700 font-bold leading-normal bg-indigo-50/70 p-2 rounded border border-indigo-150">
            💡 タイムテーブルの空いている時間スロットをタップするだけで、候補日程の追加・削除が直感的に行えます！
          </p>
        </div>

        {/* タイムテーブル本体。レスポンシブなスクロールコンテナ */}
        <div className="overflow-x-auto rounded border border-gray-250 bg-white max-h-[380px] scrollbar-thin">
          <table className="w-full border-collapse text-left min-w-[650px] table-fixed">
            <thead>
              <tr className="bg-gray-100 border-b border-gray-200 text-[10px] font-bold text-gray-600">
                <th className="py-2 px-2 text-center w-[11%] border-r border-gray-200 sticky left-0 bg-gray-100 z-10">時間帯</th>
                {days.map((day, dIdx) => {
                  const isSat = day.weekdayJa === '土';
                  const isSun = day.weekdayJa === '日';
                  let thColor = "text-gray-700";
                  if (isSat) thColor = "text-blue-500 bg-blue-50/40";
                  if (isSun) thColor = "text-red-500 bg-red-50/40";
                  
                  return (
                    <th key={dIdx} className={`py-2 px-1 text-center w-[12%] border-r border-gray-200 ${thColor}`}>
                      <div>{day.weekdayJa}曜日</div>
                      <div className="text-[11px] font-bold mt-0.5">{day.label}</div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {slots.map((slot, sIdx) => (
                <tr key={sIdx} className="hover:bg-gray-50/20 text-[11px] leading-tight">
                  {/* 時刻列 */}
                  <td className="py-1 px-1 text-center font-bold text-gray-500 border-r border-gray-200 bg-gray-50/50 text-[10px] sticky left-0 z-10">
                    {slot.label}
                  </td>
                  
                  {/* 各日のセル */}
                  {days.map((day, dIdx) => {
                    // HH:MM フォーマット
                    const formatTimeStr = (h: number, m: number) => {
                      return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
                    };
                    const sTime = formatTimeStr(slot.startH, slot.startM);
                    
                    let endH = slot.startH;
                    let endM = slot.startM + weekSlotDuration;
                    if (endM >= 60) {
                      endH += Math.floor(endM / 60);
                      endM = endM % 60;
                    }
                    const eTime = formatTimeStr(endH, endM);

                    // 候補に含まれるかチェック
                    const isRegistered = candidates.some(
                      c => c.date === day.formatted && c.startTime === sTime && c.endTime === eTime
                    );

                    // 他の時間帯に部分重複や同じ日に別のスロットが入っている場合はそれとなく表現する
                    const isOtherTimeSelected = candidates.some(
                      c => c.date === day.formatted && !(c.startTime === sTime && c.endTime === eTime)
                    );

                    let cellClass = "p-1 border-r border-gray-250 cursor-pointer text-center relative transition-all duration-155 select-none h-10 ";
                    
                    if (isRegistered) {
                      cellClass += "bg-brand-accent text-white font-bold ";
                    } else {
                      cellClass += "hover:bg-indigo-50/50 ";
                      if (isOtherTimeSelected) {
                        cellClass += "bg-orange-50/10 ";
                      }
                    }

                    return (
                      <td
                        key={dIdx}
                        onClick={() => handleToggleWeekSlot(day.formatted, slot.startH, slot.startM, weekSlotDuration)}
                        className={cellClass}
                        title={`${day.formatted} ${slot.label} を追加または解除`}
                      >
                        {isRegistered ? (
                          <div className="flex flex-col items-center justify-center h-full">
                            <span className="text-[10px] bg-white/20 px-1 py-0.2 rounded leading-none text-white font-medium">選択中</span>
                          </div>
                        ) : (
                          <div className="flex items-center justify-center h-full">
                            {isOtherTimeSelected && (
                              <span className="h-1.5 w-1.5 bg-orange-400 rounded-full" title="同日に別時間帯が登録されています" />
                            )}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        
        {/* クイックマニュアル追加を下に一応搭載（変則登録用） */}
        <div className="bg-white p-2.5 rounded border border-gray-200">
          <span className="block text-[10px] font-bold text-gray-500 mb-1.5">
            💡 カレンダー外：任意の変則的な時間（例：12:15〜13:45）を1日程ずつ手書き・指定して追加したい場合：
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
            <div>
              <label htmlFor="manual-date" className="block text-[9px] font-bold text-gray-400 mb-0.5">追加したい日付</label>
              <input
                type="date"
                id="manual-date"
                value={currentDate}
                onChange={(e) => setCurrentDate(e.target.value)}
                className="block w-full rounded border border-gray-300 px-2 py-1 text-xs text-gray-900 bg-white"
              />
            </div>
            <div>
              <label htmlFor="manual-times" className="block text-[9px] font-bold text-gray-400 mb-0.5">時間帯指定</label>
              <div className="grid grid-cols-2 gap-1">
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="block w-full rounded border border-gray-300 px-1 py-1 text-xs text-gray-900 bg-white"
                />
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="block w-full rounded border border-gray-300 px-1 py-1 text-xs text-gray-900 bg-white"
                />
              </div>
            </div>
            <div>
              <button
                type="button"
                onClick={handleAddCandidate}
                className="w-full flex items-center justify-center gap-1 py-1 bg-gray-200 hover:bg-gray-250 border border-gray-300 text-gray-700 rounded text-xs font-bold transition shadow-2xs cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                この特定の日程を追加
              </button>
            </div>
          </div>
        </div>

      </div>
    );
  };

  // 【MonthView】月間カレンダー表示（日付をポチっと選んで、時間帯指定を追加）
  const renderSimpleMiniCalendar = () => {
    const days = getDaysInMonth(calendarMonth);
    const todayStr = new Date().toISOString().split('T')[0];

    return (
      <div className="bg-gray-50 border border-gray-200 p-3 rounded-md space-y-3.5">
        <div className="space-y-2">
          <span className="text-[11px] font-bold text-gray-700 flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-brand-accent" />
            事前準備：登録したい「時間枠」を指定して、カレンダーをポチポチしてください
          </span>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white p-2.5 rounded border border-gray-200">
            <div>
              <label className="block text-[10px] font-bold text-gray-400 mb-0.5">時間帯（開始〜終了）</label>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="time"
                  id="event-start-time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="block w-full rounded border border-gray-300 px-1.5 py-1 text-xs text-gray-900 focus:ring-1 focus:ring-brand-accent focus:border-brand-accent bg-white"
                />
                <input
                  type="time"
                  id="event-end-time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="block w-full rounded border border-gray-300 px-1.5 py-1 text-xs text-gray-900 focus:ring-1 focus:ring-brand-accent focus:border-brand-accent bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-gray-400 mb-0.5">時間帯プリセット</label>
              <div className="flex flex-wrap gap-1 leading-none mt-1">
                {TIME_PRESETS.map((preset, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => {
                      setStartTime(preset.start);
                      setEndTime(preset.end);
                    }}
                    className="px-1.5 py-1 rounded bg-slate-50 hover:bg-slate-100 text-slate-800 transition border border-gray-300 font-bold whitespace-nowrap text-[9px] cursor-pointer"
                  >
                    {preset.label.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-1 bg-white p-2.5 rounded border border-gray-200">
          <div className="flex items-center justify-between pb-1 border-b border-gray-150">
            <span className="text-[10px] text-gray-500 font-bold">
              指定した時間帯で日付をタップして一発登録・登録解除：
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="p-1 hover:bg-gray-100 rounded text-gray-600 transition"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="text-[11px] font-bold text-gray-800 min-w-[75px] text-center">
                {calendarMonth.getFullYear()}年 {calendarMonth.getMonth() + 1}月
              </span>
              <button
                type="button"
                onClick={handleNextMonth}
                className="p-1 hover:bg-gray-100 rounded text-gray-600 transition"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center font-bold text-[9px] text-gray-500 py-1">
            <div className="text-red-500">日</div>
            <div>月</div>
            <div>火</div>
            <div>水</div>
            <div>木</div>
            <div>金</div>
            <div className="text-blue-500">土</div>
          </div>

          <div className="grid grid-cols-7 gap-1">
            {days.map((day, idx) => {
              const isRegistered = candidates.some(
                c => c.date === day.formatted && c.startTime === startTime && c.endTime === endTime
              );

              const otherRegisteredCount = candidates.filter(
                c => c.date === day.formatted && !(c.startTime === startTime && c.endTime === endTime)
              ).length;

              const isToday = day.formatted === todayStr;

              let cellClass = "relative h-9 rounded-sm flex flex-col items-center justify-between p-0.5 border text-xs cursor-pointer select-none transition-all duration-150 ";

              if (isRegistered) {
                cellClass += "bg-brand-accent hover:bg-brand-accent-hover text-white font-bold border-brand-accent shadow-2xs ";
              } else {
                cellClass += "hover:bg-gray-100 border-gray-150 ";
                if (day.isCurrentMonth) {
                  cellClass += "text-gray-900 bg-white ";
                } else {
                  cellClass += "text-gray-300 bg-gray-50/50 ";
                }
              }

              if (isToday) {
                cellClass += "ring-1 ring-brand-primary ";
              }

              return (
                <div
                  key={idx}
                  onClick={() => handleToggleDateMonth(day.formatted)}
                  className={cellClass}
                  title={`${day.formatted} ${startTime}〜${endTime} をトグル`}
                >
                  {isToday && (
                    <span className="absolute top-0 right-0 text-[6px] px-0.5 bg-brand-primary text-white scale-75 origin-top-right rounded-bl-xs leading-none">
                      今日
                    </span>
                  )}
                  <span className="text-[11px] font-bold mt-0.5">{day.date.getDate()}</span>
                  <div className="flex gap-0.5 justify-center mt-auto mb-0.5 h-1">
                    {otherRegisteredCount > 0 && (
                      <span className="block h-1 w-1 rounded-full bg-orange-500 animate-pulse" />
                    )}
                    {isRegistered && (
                      <span className="block h-1 w-1 rounded-full bg-white" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div id="event-create-container" className="max-w-6xl mx-auto py-5 px-3 sm:px-4">
      {/* サービス紹介・デジタル庁デザインに基づくフラットでスマートなメッセージ */}
      <div className="text-left border-l-4 border-brand-primary pl-2.5 py-0.5 mb-4 max-w-6xl">
        <h1 id="app-title-h1" className="text-base sm:text-lg font-bold text-gray-950 tracking-tight leading-tight">
          新規日程調整ページの作成
        </h1>
        <p className="text-[11px] text-gray-500">
          イベント情報の入力と、候補日程を直感的な「週表示タイムスケジュール」をポチポチするだけでスマートに作成・配信できます。
        </p>
      </div>

      <form id="create-event-form" onSubmit={handleSubmit} className="space-y-4">
        
        {/* 上部エリア: 左に基本設定、右に候補リストを2カラムで配置 */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          
          {/* 1. 基本設定 */}
          <div className="lg:col-span-3 bg-white p-4 rounded-md border border-gray-250 shadow-2xs">
            <h2 className="text-[11px] font-bold text-brand-primary flex items-center gap-1.5 pb-2 border-b border-gray-150 mb-3">
              <CalendarCheck className="h-3.5 w-3.5 text-brand-accent" />
              1. イベントの基本設定
            </h2>
            
            <div className="space-y-4">
              {/* イベント名 & よく使う【】タグ */}
              <div>
                <label htmlFor="event-title" className="block text-[11px] font-bold text-gray-700 mb-1">
                  イベント名（件名） <span className="text-red-650 font-bold">*</span>
                </label>
                <input
                  type="text"
                  id="event-title"
                  placeholder="例：プロジェクト定例、食事会、面接"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="block w-full rounded border border-gray-350 px-2.5 py-1.5 text-xs focus:border-brand-accent focus:ring-1 focus:ring-brand-accent bg-white text-gray-900"
                  required
                />
                
                {/* 【】を楽に入力するクイックタグツール */}
                <div className="mt-1.5 space-y-1">
                  <div className="flex flex-wrap gap-1 items-center">
                    <span className="text-[10px] text-gray-400 font-bold mr-1">ワンタップで【分類】を挿入・置換:</span>
                    {QUICK_TAGS.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => handleApplyTag(tag)}
                        className="px-1.5 py-0.5 rounded text-[10px] bg-slate-50 hover:bg-slate-100 border border-gray-250 text-slate-700 transition font-bold cursor-pointer"
                        title={`${tag}をイベント名の先頭に代入/置換`}
                      >
                        {tag.replace(/[【】]/g, '')}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 説明・備考 */}
              <div>
                <label htmlFor="event-description" className="block text-[11px] font-bold text-gray-700 mb-1">
                  説明・備考（任意）
                </label>
                <textarea
                  id="event-description"
                  rows={3}
                  placeholder="場所、会費、アジェンダなどの伝達事項を記入します。"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="block w-full rounded border border-gray-350 px-2.5 py-1.5 text-xs focus:border-brand-accent focus:ring-1 focus:ring-brand-accent bg-white text-gray-900 h-[82px] resize-none"
                />
              </div>
            </div>
          </div>

          {/* 右側のカラム: リストプレビュー & サブミット */}
          <div className="lg:col-span-2 flex flex-col justify-between bg-white p-4 rounded-md border border-gray-250 shadow-2xs min-h-[240px]">
            <div>
              <div className="flex items-center justify-between pb-1.5 border-b border-gray-150 mb-2">
                <h3 className="text-[11px] font-bold text-brand-primary">
                  現在の候補日程リスト ({candidates.length})
                </h3>
                {candidates.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCandidates([]);
                      setParseSuccessCount(null);
                    }}
                    className="text-[10px] text-brand-danger hover:underline font-bold cursor-pointer"
                  >
                    リストクリア
                  </button>
                )}
              </div>

              {/* 追加成功数バッジのアラーム */}
              {parseSuccessCount !== null && parseSuccessCount > 0 && (
                <div className="mb-2 p-1 px-2 rounded-sm bg-green-50 border border-green-250 text-[10px] text-green-700 font-bold flex items-center justify-between animation-fade-in">
                  <span>✨ {parseSuccessCount}件の日程を追加しました！</span>
                  <button
                    type="button"
                    onClick={() => setParseSuccessCount(null)}
                    className="text-[9px] hover:underline"
                  >
                    閉じる
                  </button>
                </div>
              )}

              {candidates.length === 0 ? (
                <div id="no-candidates-placeholder" className="py-8 flex flex-col items-center justify-center text-center border border-dashed border-gray-200 rounded bg-gray-50/40">
                  <Calendar className="h-5 w-5 text-gray-350 mb-1" />
                  <p className="text-[11px] text-gray-400 font-bold">候補は選ばれていません</p>
                  <p className="text-[9px] text-gray-400 max-w-[200px] leading-tight mt-1">
                    下部の週間タイムテーブルをポチポチタップして日程候補を追加してください。
                  </p>
                </div>
              ) : (
                <div id="candidates-list-wrapper" className="space-y-1 max-h-[160px] overflow-y-auto pr-0.5 scrollbar-thin">
                  {candidates.map((c, index) => (
                    <div
                      key={index}
                      className="group flex items-center justify-between bg-gray-50 px-2 py-1 rounded border border-gray-150 hover:border-brand-accent transition duration-150 animate-fade-in"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="text-[9px] font-bold text-gray-400 shrink-0">
                          #{index + 1}
                        </span>
                        <div className="flex flex-wrap items-baseline gap-x-1.5">
                          <span className="text-xs font-bold text-gray-900 leading-tight">
                            {formatJapaneseDate(c.date)}
                          </span>
                          <span className="text-[10px] text-gray-500 font-semibold leading-none">
                            {c.startTime} 〜 {c.endTime}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveCandidate(index)}
                        className="p-1 text-gray-400 hover:text-brand-danger rounded transition opacity-100 cursor-pointer"
                        title="削除"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* イベント登録実行ボタン */}
            <div className="mt-4 pt-2.5 border-t border-gray-150">
              <button
                type="submit"
                id="submit-event-btn"
                disabled={isLoading || candidates.length === 0}
                className="w-full flex items-center justify-center gap-1 px-4 py-2 bg-brand-primary hover:bg-brand-primary-hover text-white rounded text-xs font-bold shadow-md disabled:opacity-50 disabled:pointer-events-none transition cursor-pointer"
              >
                {isLoading ? 'ページを作成中...' : 'この内容で日程調整を開始する'}
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          </div>

        </div>

        {/* 下部エリア: 左右いっぱいに全幅で広げる候補日程追加 */}
        <div className="bg-white p-4 rounded-md border border-gray-250 shadow-2xs space-y-3">
          <div className="flex items-center justify-between pb-1.5 border-b border-gray-155">
            <h2 className="text-[11px] font-bold text-brand-primary flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-brand-accent" />
              2. 候補日程の追加設定
            </h2>
            
            {/* 切り替え操作 */}
            <div className="flex bg-gray-100 p-0.5 rounded text-[9px] font-bold">
              <button
                type="button"
                onClick={() => setInputMode('week')}
                className={`px-2 py-0.5 rounded-sm transition-all cursor-pointer ${
                  inputMode === 'week'
                    ? 'bg-white text-gray-900 shadow-2xs'
                    : 'text-gray-400 hover:text-gray-800'
                }`}
              >
                【推奨】週表示タイムテーブル
              </button>
              <button
                type="button"
                onClick={() => setInputMode('month')}
                className={`px-2 py-0.5 rounded-sm transition-all cursor-pointer ${
                  inputMode === 'month'
                    ? 'bg-white text-gray-900 shadow-2xs'
                    : 'text-gray-400 hover:text-gray-800'
                }`}
              >
                月表示から選択
              </button>
              <button
                type="button"
                onClick={() => setInputMode('text')}
                className={`px-2 py-0.5 rounded-sm transition-all cursor-pointer ${
                  inputMode === 'text'
                    ? 'bg-white text-gray-900 shadow-2xs'
                    : 'text-gray-400 hover:text-gray-800'
                }`}
              >
                テキストから解析
              </button>
            </div>
          </div>

          {inputMode === 'week' && renderWeekView()}
          {inputMode === 'month' && renderSimpleMiniCalendar()}
          {inputMode === 'text' && (
            <div className="space-y-2.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="bulk-text-input" className="block text-[10px] font-bold text-gray-500">
                    メール文面のコピペや、雑多なメモから日程 candidates を抽出
                  </label>
                  <span className="text-[9px] text-gray-400 font-medium">※ 日付と時間帯が含まれていればOK</span>
                </div>
                <textarea
                  id="bulk-text-input"
                  rows={4}
                  placeholder="【入力例】&#13;・6月20日(土) 19:00〜21:00&#13;・6/25 15:00-17:00&#13;・2026-07-01 10:00〜12:00"
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  className="block w-full font-mono text-[11px] rounded border border-gray-350 p-2.5 focus:border-brand-accent focus:ring-1 focus:ring-brand-accent bg-white text-gray-900 resize-none h-24"
                />
              </div>

              <button
                type="button"
                onClick={handleBulkAdd}
                disabled={!bulkText.trim()}
                className="w-full py-1.5 px-3 bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-50 text-white rounded text-[11px] font-bold transition cursor-pointer"
              >
                テキストから日程を抽出する
              </button>
            </div>
          )}
        </div>

      </form>
    </div>
  );
}
