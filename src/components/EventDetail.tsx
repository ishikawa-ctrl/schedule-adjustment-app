import React, { useState } from 'react';
import { 
  Calendar, Clock, Check, HelpCircle, X, Copy, CheckCircle2, 
  Trash2, Award, CalendarDays, ExternalLink, MessageSquare, AlertCircle, Undo2,
  Sparkles, Smile, PartyPopper
} from 'lucide-react';
import { ScheduleEvent, ChoiceType, Response } from '../types';
import { formatJapaneseDate, generateGoogleCalendarUrl } from '../utils';
import { motion, AnimatePresence } from 'motion/react';

const LUCKY_MESSAGES = [
  "✨ 調整スキルが素晴らしいです！サクサク日程が決まりそうな良い気流が漂っています！",
  "🍱 美味しいお店のご飯や楽しいアジェンダが待っている予感！",
  "🤝 主催者やメンバーへの温かいお気遣いを感じる、とても素敵で優しい回答です！",
  "🌟 今日は予定調整がスピーディに進む『超・スケジュール大吉』の日です！",
  "🔮 コミュニケーション運上昇中！調整したその日は素晴らしい思い出になりそう！",
  "☕ この日程が決まったら、オシャレで心地よいおやつ＆コーヒータイムを挟むのがオススメです。",
  "🌈 回答完了！みんなの空き状況とベストマッチする素晴らしい日程が見つかりますように！"
];

const getLuckyMessage = (userName: string) => {
  if (!userName.trim()) return '';
  let sum = 0;
  for (let i = 0; i < userName.length; i++) {
    sum += userName.charCodeAt(i);
  }
  return LUCKY_MESSAGES[sum % LUCKY_MESSAGES.length];
};


interface EventDetailProps {
  event: ScheduleEvent;
  onAddResponse: (name: string, choices: Record<string, ChoiceType>, comment: string, responseId?: string) => Promise<void>;
  onDeleteResponse: (responseId: string) => Promise<void>;
  onFinalizeEvent: (finalizedCandidateId: string | null) => Promise<void>;
  onBackToHome: () => void;
  isLoading: boolean;
}

export default function EventDetail({
  event,
  onAddResponse,
  onDeleteResponse,
  onFinalizeEvent,
  onBackToHome,
  isLoading,
}: EventDetailProps) {
  const [name, setName] = useState('');
  const [choices, setChoices] = useState<Record<string, ChoiceType>>({});
  const [comment, setComment] = useState('');
  
  // 回答追加/更新時の状態管理
  const [editingResponseId, setEditingResponseId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  
  // 日程設定用（主催者）
  const [isFinalizeMode, setIsFinalizeMode] = useState(false);

  // 遊び心：お祝いToast用
  const [showSuccessToast, setShowSuccessToast] = useState(false);
  const [lastSuccessName, setLastSuccessName] = useState('');

  // 回答時の表示モード ('calendar': カレンダーWeekView風、 'list': リスト形式)
  const [answerViewMode, setAnswerViewMode] = useState<'calendar' | 'list'>('calendar');

  // 候補日程を日付ごとにグループ化
  const candidatesByDate = event.candidates.reduce((acc, cand) => {
    if (!acc[cand.date]) {
      acc[cand.date] = [];
    }
    acc[cand.date].push(cand);
    return acc;
  }, {} as Record<string, typeof event.candidates>);

  // 日付（キー）をカレンダー昇順にソート
  const sortedDates = Object.keys(candidatesByDate).sort();

  // 候補日程カードタップ時の ◯ → △ → ✕トグル巡回型選択
  const handleToggleChoiceCycle = (candId: string) => {
    const current = choices[candId] || 'no';
    let next: ChoiceType = 'yes';
    if (current === 'yes') next = 'maybe';
    else if (current === 'maybe') next = 'no';
    
    handleChoiceSelect(candId, next);
  };

  // 各日程の「まる」「さんかく」「ばつ」の集計 (◯=2, △=1, ✕=0)
  const candidateScores = event.candidates.map((c) => {
    let yesCount = 0;
    let maybeCount = 0;
    let noCount = 0;

    event.responses.forEach((resp) => {
      const choice = resp.choices[c.id];
      if (choice === 'yes') yesCount++;
      else if (choice === 'maybe') maybeCount++;
      else noCount++;
    });

    const score = yesCount * 2 + maybeCount * 1;
    return {
      candidateId: c.id,
      yesCount,
      maybeCount,
      noCount,
      score,
    };
  });

  // 最もスコアが高い日程
  const highestScoreObj = [...candidateScores].sort((a, b) => b.score - a.score)[0];
  const hasResponses = event.responses.length > 0;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const startEditResponse = (resp: Response) => {
    setEditingResponseId(resp.id);
    setName(resp.name);
    setChoices(resp.choices);
    setComment(resp.comment);
    
    // 回答フォームへスクロール
    const element = document.getElementById('response-form-area');
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const cancelEditResponse = () => {
    setEditingResponseId(null);
    setName('');
    const emptyChoices: Record<string, ChoiceType> = {};
    setChoices(emptyChoices);
    setComment('');
  };

  const handleChoiceSelect = (candidateId: string, value: ChoiceType) => {
    setChoices((prev) => ({
      ...prev,
      [candidateId]: value,
    }));
  };

  const submitResponse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      alert('お名前を入力してください。');
      return;
    }

    const fullChoices = { ...choices };
    event.candidates.forEach((c) => {
      if (!fullChoices[c.id]) {
        fullChoices[c.id] = 'no';
      }
    });

    await onAddResponse(name, fullChoices, comment, editingResponseId || undefined);
    
    // 送信後の可愛いお祝い演出
    setLastSuccessName(name);
    setShowSuccessToast(true);
    setTimeout(() => {
      setShowSuccessToast(false);
    }, 4500);

    cancelEditResponse();
  };

  const handleRegisterToCalendar = (candidateId: string) => {
    const cand = event.candidates.find((c) => c.id === candidateId);
    if (cand) {
      const url = generateGoogleCalendarUrl(event, cand);
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const finalizedCandidate = event.candidates.find((c) => c.id === event.finalizedCandidateId);

  const renderHeaderSection = () => {
    const finalizedCandidate = event.candidates.find((c) => c.id === event.finalizedCandidateId);
    return (
      <div className="space-y-4">
        {/* 操作バー: 戻る ＆ コピー（より見やすく） */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex items-center gap-1.5 font-bold text-gray-600 hover:text-brand-primary transition cursor-pointer text-sm"
          >
            <Undo2 className="h-4 w-4" />
            新規作成に戻る
          </button>

          {/* コピーシェア widget */}
          <div className="flex items-center gap-2 bg-white border border-gray-300 p-1 pl-3 rounded-lg shadow-2xs max-w-full">
            <span className="text-xs text-gray-600 font-medium truncate max-w-[140px] sm:max-w-[320px]">
              {window.location.href}
            </span>
            <button
              type="button"
              id="copy-link-btn"
              onClick={handleCopyLink}
              className="flex items-center gap-1.5 text-xs bg-brand-accent hover:bg-brand-accent-hover text-white font-bold py-1.5 px-3 rounded-md transition shrink-0 cursor-pointer shadow-3xs"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  コピー済
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  リンクをコピーして共有
                </>
              )}
            </button>
          </div>
        </div>

        {/* イベント概要カード */}
        <div className="bg-white rounded-lg border border-gray-250 shadow-2xs p-5 sm:p-6">
          <div>
            <span className="text-xs uppercase font-bold text-brand-primary tracking-widest bg-slate-100 px-2.5 py-1 rounded">
              調整イベント
            </span>
            <h1 id="event-detail-title" className="text-xl sm:text-2xl font-bold text-gray-950 tracking-tight mt-3">
              {event.title}
            </h1>
            {event.description ? (
              <p className="mt-3 text-gray-700 text-sm leading-relaxed whitespace-pre-wrap bg-slate-50/70 p-4 rounded-lg border border-gray-200">
                {event.description}
              </p>
            ) : (
              <p className="mt-3 text-xs italic text-gray-400">説明はありません</p>
            )}
          </div>

          {/* 決定日程のハイライト表示 */}
          {finalizedCandidate && (
            <div id="finalized-alert-banner" className="bg-emerald-50 border-l-4 border-brand-success p-4 rounded-r-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-5 shadow-3xs">
              <div className="flex items-start gap-3">
                <div className="p-2 bg-brand-success/15 text-brand-success rounded-md">
                  <CalendarDays className="h-5 w-5" />
                </div>
                <div>
                  <span className="text-[10px] font-bold text-brand-success-hover uppercase tracking-widest bg-emerald-100 px-2 py-0.5 rounded">
                    確定日時
                  </span>
                  <div className="text-base font-bold text-gray-950 mt-1">
                    {formatJapaneseDate(finalizedCandidate.date)}{' '}
                    <span className="text-brand-success font-bold ml-1.5">
                      {finalizedCandidate.startTime} 〜 {finalizedCandidate.endTime}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                id="register-gcal-btn"
                onClick={() => handleRegisterToCalendar(finalizedCandidate.id)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 bg-brand-success hover:bg-brand-success/90 text-white font-bold text-sm px-4 py-2 rounded-lg transition cursor-pointer shadow-3xs"
              >
                <ExternalLink className="h-4 w-4" />
                Googleカレンダーに登録
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderResponseFormSection = () => {
    return (
      <div id="response-form-area" className="bg-white rounded-lg border border-gray-250 shadow-2xs p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-150 pb-3 mb-2">
          <div>
            <h2 className="text-base font-bold text-brand-primary flex items-center gap-1.5">
              <Smile className="h-5 w-5 text-brand-accent animate-pulse" />
              {editingResponseId ? `回答を修正する（${name}さん）` : 'あなたの日程をポチポチ回答'}
            </h2>
            <p className="text-xs text-gray-500 mt-1">
              現在の候補日時から、参加可能なスロット（◯）、未定・条件付き（△）、参加不可（✕）を登録します。
            </p>
          </div>

          {/* 表示モード切り替えスイッチ */}
          <div className="flex bg-gray-100 p-0.5 rounded-lg text-xs font-bold self-start sm:self-auto shrink-0 border border-gray-200">
            <button
              type="button"
              onClick={() => setAnswerViewMode('calendar')}
              className={`px-3 py-1 rounded transition-all cursor-pointer ${
                answerViewMode === 'calendar'
                  ? 'bg-white text-gray-955 shadow-3xs border border-gray-200/50'
                  : 'text-gray-400 hover:text-gray-800'
              }`}
            >
              📅 カレンダー週間表示
            </button>
            <button
              type="button"
              onClick={() => setAnswerViewMode('list')}
              className={`px-3 py-1 rounded transition-all cursor-pointer ${
                answerViewMode === 'list'
                  ? 'bg-white text-gray-955 shadow-3xs border border-gray-200/50'
                  : 'text-gray-400 hover:text-gray-800'
              }`}
            >
              📃 シンプルリスト
            </button>
          </div>
        </div>

        <form onSubmit={submitResponse} className="space-y-4">
          <div className="max-w-md">
            <label htmlFor="responder-name" className="block text-xs font-bold text-gray-855 mb-1.5">
              回答者のお名前 <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              id="responder-name"
              placeholder="例：山田、佐藤(開発)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="block w-full rounded-md border border-gray-350 px-3.5 py-2 text-sm focus:border-brand-accent focus:ring-1 focus:ring-brand-accent bg-white text-gray-900"
              required
            />
            
            {/* 🌸 遊び心：お名前が入ると、おみくじ応援メッセージふわっと出現 */}
            <AnimatePresence>
              {name.trim().length > 0 && (
                <motion.div
                  initial={{ opacity: 0, height: 0, y: -4 }}
                  animate={{ opacity: 1, height: 'auto', y: 0 }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-2 text-xs text-indigo-750 bg-indigo-50/50 p-2 rounded border border-indigo-100 flex items-center gap-1.5"
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-500 fill-amber-300 shrink-0" />
                  <span className="font-semibold">{getLuckyMessage(name)}</span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-855 mb-2">
              希望スケジュールの選択 <span className="text-red-500">*</span>
            </label>

            {answerViewMode === 'calendar' ? (
              // 🌸 【回答側WeekView】曜日列ごとに時間枠カードがマッピングされた、イケてるカレンダー風縦割調整UI 
              <div className="bg-slate-50/50 border border-gray-200 p-4 rounded-lg">
                <p className="text-xs text-brand-primary font-bold bg-indigo-50/40 p-2.5 rounded-lg mb-4 border border-indigo-150/60 leading-relaxed">
                  💡 枠全体をタップすると【◯ → △ → ✕】と巡回切り替え可能です。また、各ボタンをダイレクトにクリックして決定することもできます。
                </p>

                {/* 曜日カラムを横に並べる。スマホではスライド式に横スクロール */}
                <div id="answer-week-scroller" className="flex gap-3.5 pb-2 overflow-x-auto scrollbar-thin select-none">
                  {sortedDates.map((dateYmd) => {
                    const groupCandidates = candidatesByDate[dateYmd] || [];
                    const tempDate = new Date(dateYmd);
                    const weekdaysJa = ['日', '月', '火', '水', '木', '金', '土'];
                    const weekdayJa = weekdaysJa[tempDate.getDay()];
                    
                    const isSat = tempDate.getDay() === 6;
                    const isSun = tempDate.getDay() === 0;
                    let thColor = "bg-slate-100 text-slate-800 border-slate-200";
                    if (isSat) thColor = "bg-blue-50/80 text-blue-600 border-blue-200";
                    if (isSun) thColor = "bg-red-50/80 text-red-650 border-red-200";

                    return (
                      <div
                        key={dateYmd}
                        className="flex-shrink-0 w-[180px] bg-white rounded-lg border border-gray-200 shadow-3xs overflow-hidden flex flex-col"
                      >
                        {/* 曜日のレーンヘッダー */}
                        <div className={`py-2 px-3 text-center border-b font-bold text-xs leading-tight ${thColor}`}>
                          <div className="text-xs">{weekdayJa}曜日</div>
                          <div className="text-[11px] opacity-90 mt-0.5 font-semibold">
                            {tempDate.getMonth() + 1}/{tempDate.getDate()}
                          </div>
                        </div>

                        {/* その日の時間帯カードの縦積み（開始時刻順） */}
                        <div className="p-2 space-y-2 bg-slate-50/30 flex-1 min-h-[180px]">
                          {groupCandidates.map((cand) => {
                            const currentChoice = choices[cand.id] || 'no';

                            // 選択に応じたカラー設定
                            let cardClass = "p-2.5 rounded-lg border text-left transition-all duration-150 cursor-pointer relative shadow-3xs flex flex-col justify-between min-h-[90px] group select-none ";
                            
                            if (currentChoice === 'yes') {
                              cardClass += "bg-emerald-50/80 border-emerald-400 text-emerald-950 ring-1 ring-emerald-500/10";
                            } else if (currentChoice === 'maybe') {
                              cardClass += "bg-amber-50 border-amber-300 text-amber-950 ring-1 ring-amber-500/10";
                            } else {
                              cardClass += "bg-white border-gray-250 hover:bg-slate-50/70 hover:border-gray-300 text-gray-500";
                            }

                            return (
                              <div
                                key={cand.id}
                                onClick={() => handleToggleChoiceCycle(cand.id)}
                                className={cardClass}
                                title={`${cand.startTime}〜${cand.endTime} の回答を切り替え`}
                              >
                                {/* 時間帯表記 */}
                                <div className="text-xs font-bold leading-tight block">
                                  {cand.startTime}
                                  <span className="block text-[10px] font-normal text-gray-400 leading-none my-0.5">〜</span>
                                  {cand.endTime}
                                </div>

                                {/* 現在のポチポチ選択ステータス */}
                                <div className="mt-2.5 flex flex-col border-t border-gray-150/40 pt-1.5 pointer-events-auto gap-2">
                                  <span className="text-[10px] text-gray-550 font-bold leading-none select-none group-hover:text-gray-750">
                                    選択: {currentChoice === 'yes' ? '◯ 参加可能' : currentChoice === 'maybe' ? '△ 未定・条件付' : '✕ 不可'}
                                  </span>
                                  
                                  <div className="flex gap-1 justify-end" onClick={(e) => e.stopPropagation()}>
                                    <motion.button
                                      whileTap={{ scale: 0.8 }}
                                      whileHover={{ scale: 1.15 }}
                                      type="button"
                                      onClick={() => handleChoiceSelect(cand.id, 'yes')}
                                      className={`h-6 w-6 rounded-full flex items-center justify-center text-xs font-bold border transition-all cursor-pointer ${
                                        currentChoice === 'yes'
                                          ? 'bg-brand-success text-white border-brand-success shadow-3xs font-black'
                                          : 'bg-white text-gray-400 hover:text-brand-success border-gray-250 hover:border-brand-success'
                                      }`}
                                      title="参加可能(◯)"
                                    >
                                      ◯
                                    </motion.button>
                                    <motion.button
                                      whileTap={{ scale: 0.8 }}
                                      whileHover={{ scale: 1.15 }}
                                      type="button"
                                      onClick={() => handleChoiceSelect(cand.id, 'maybe')}
                                      className={`h-6 w-6 rounded-full flex items-center justify-center text-xs font-bold border transition-all cursor-pointer ${
                                        currentChoice === 'maybe'
                                          ? 'bg-brand-warning text-white border-brand-warning shadow-3xs font-black'
                                          : 'bg-white text-gray-400 hover:text-brand-warning border-gray-250 hover:border-brand-warning'
                                      }`}
                                      title="未定・条件あり(△)"
                                    >
                                      △
                                    </motion.button>
                                    <motion.button
                                      whileTap={{ scale: 0.8 }}
                                      whileHover={{ scale: 1.15 }}
                                      type="button"
                                      onClick={() => handleChoiceSelect(cand.id, 'no')}
                                      className={`h-6 w-6 rounded-full flex items-center justify-center text-xs font-bold border transition-all cursor-pointer ${
                                        currentChoice === 'no'
                                          ? 'bg-brand-danger text-white border-brand-danger shadow-3xs font-black'
                                          : 'bg-white text-gray-400 hover:text-brand-danger border-gray-250 hover:border-brand-danger'
                                      }`}
                                      title="不参加(✕)"
                                    >
                                      ✕
                                    </motion.button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              // 従来型のシンプルリスト表示
              <div className="space-y-1.5 max-w-2xl bg-slate-50/30 p-3 rounded-lg border border-gray-200">
                {event.candidates.map((cand) => {
                  const currentChoice = choices[cand.id] || 'no';

                  return (
                    <div
                      key={cand.id}
                      className="flex items-center justify-between p-2.5 px-4 bg-white hover:bg-slate-50 rounded-lg border border-gray-150 gap-2"
                    >
                      <div>
                        <div className="text-sm font-bold text-gray-900">
                          {formatJapaneseDate(cand.date)}
                        </div>
                        <div className="text-xs text-gray-500 font-semibold">
                          {cand.startTime} 〜 {cand.endTime}
                        </div>
                      </div>

                      <div className="flex bg-slate-50 border border-gray-300 rounded-lg p-0.5 shrink-0 gap-1 shadow-3xs">
                        <motion.button
                          whileTap={{ scale: 0.85 }}
                          type="button"
                          id={`choice-yes-${cand.id}`}
                          onClick={() => handleChoiceSelect(cand.id, 'yes')}
                          className={`flex items-center justify-center w-11 py-1 rounded-md text-sm font-bold transition-all cursor-pointer ${
                            currentChoice === 'yes'
                              ? 'bg-brand-success text-white shadow-3xs'
                              : 'text-gray-450 hover:text-gray-805'
                          }`}
                        >
                          ◯
                        </motion.button>
                        <motion.button
                          whileTap={{ scale: 0.85 }}
                          type="button"
                          id={`choice-maybe-${cand.id}`}
                          onClick={() => handleChoiceSelect(cand.id, 'maybe')}
                          className={`flex items-center justify-center w-11 py-1 rounded-md text-sm font-bold transition-all cursor-pointer ${
                            currentChoice === 'maybe'
                              ? 'bg-brand-warning text-white shadow-3xs'
                              : 'text-gray-455 hover:text-gray-805'
                          }`}
                        >
                          △
                        </motion.button>
                        <motion.button
                          whileTap={{ scale: 0.85 }}
                          type="button"
                          id={`choice-no-${cand.id}`}
                          onClick={() => handleChoiceSelect(cand.id, 'no')}
                          className={`flex items-center justify-center w-11 py-1 rounded-md text-sm font-bold transition-all cursor-pointer ${
                            currentChoice === 'no'
                              ? 'bg-brand-danger text-white shadow-3xs'
                              : 'text-gray-455 hover:text-gray-805'
                          }`}
                        >
                          ✕
                        </motion.button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="responder-comment" className="block text-xs font-bold text-gray-800 mb-1.5">
              コメント（メモ）
            </label>
            <textarea
              id="responder-comment"
              rows={2}
              placeholder="例：◯の日であれば調整可能です。よろしくお願いいたします。"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="block w-full max-w-2xl rounded-md border border-gray-350 px-3.5 py-2 text-sm focus:border-brand-accent focus:ring-1 focus:ring-brand-accent bg-white text-gray-900 shadow-3xs"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              id="submit-response-btn"
              disabled={isLoading}
              className="px-5 py-2.5 bg-brand-primary hover:bg-brand-primary-hover text-white rounded-md text-sm font-bold shadow-2xs transition cursor-pointer"
            >
              {editingResponseId ? '内容を更新して保存' : '回答を送信・登録する'}
            </button>
            
            {editingResponseId && (
              <button
                type="button"
                id="cancel-edit-btn"
                onClick={cancelEditResponse}
                className="px-5 py-2.5 bg-white hover:bg-gray-100 text-gray-650 rounded-md text-sm font-bold border border-gray-300 transition cursor-pointer"
              >
                キャンセル
              </button>
            )}
          </div>
        </form>
      </div>
    );
  };

  const renderAggregateSection = () => {
    return (
      <div className="bg-white rounded-lg border border-gray-250 shadow-2xs p-5 sm:p-6 space-y-4">
        <div id="section-aggregate" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-150">
          <div>
            <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <span>みんなの日程集計テーブル</span>
              <span className="text-xs px-2.5 py-0.5 bg-slate-100 text-slate-700 rounded-full font-bold">
                回答 {event.responses.length} 人
              </span>
            </h2>
          </div>

          {/* 主催者操作: 日程の決定 */}
          <div className="flex items-center gap-2 text-sm">
            {!isFinalizeMode ? (
              <button
                type="button"
                id="toggle-finalize-btn"
                onClick={() => setIsFinalizeMode(true)}
                className="text-xs bg-white hover:bg-gray-50 text-gray-700 border border-gray-300 font-bold py-1.5 px-3 rounded-md transition cursor-pointer"
              >
                {event.finalizedCandidateId ? '確定日程を変更' : '決定日程をマーク'}
              </button>
            ) : (
              <div className="flex items-center gap-1.5 bg-gray-50 p-1.5 rounded-md border border-gray-300 text-xs">
                <span className="text-xs text-gray-500 font-bold px-1">マーク対象を選択:</span>
                <select
                  id="finalized-select"
                  value={event.finalizedCandidateId || ''}
                  onChange={(e) => {
                    onFinalizeEvent(e.target.value || null);
                    setIsFinalizeMode(false);
                  }}
                  className="bg-white border border-gray-300 rounded text-xs font-semibold p-1 py-0.5 text-gray-855"
                >
                  <option value="">未決定 (解除)</option>
                  {event.candidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {formatJapaneseDate(c.date)} {c.startTime}〜
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  id="cancel-finalize-btn"
                  onClick={() => setIsFinalizeMode(false)}
                  className="text-xs text-gray-500 hover:text-gray-950 px-1 font-bold"
                >
                  閉じる
                </button>
              </div>
            )}
          </div>
        </div>

        {/* スモール＆コンパクトな集計グリッド */}
        <div id="aggregate-grid-container" className="overflow-x-auto rounded-lg border border-gray-200 mt-3 shadow-3xs">
          <table className="w-full border-collapse text-left min-w-[550px]">
            <thead>
              <tr className="bg-slate-50 border-b border-gray-200 text-xs font-bold text-gray-500">
                <th className="py-3 px-3.5 sticky left-0 bg-slate-50 z-10 w-[220px] border-r border-gray-200">日程候補</th>
                <th className="py-3 px-3.5 text-center w-[100px] border-r border-gray-200 bg-slate-100/60 text-slate-800">得点スコア</th>
                
                {/* ユーザー個々の回答カラム */}
                {event.responses.map((resp) => (
                  <th key={resp.id} className="py-2.5 px-2 text-center min-w-[80px] border-r border-gray-150 group">
                    <div className="flex flex-col items-center justify-center">
                      <span className="text-gray-900 font-bold block truncate max-w-[75px] text-xs" title={resp.name}>
                        {resp.name}
                      </span>
                      <div className="flex items-center gap-1.5 mt-1 text-[10px]">
                        <button
                          type="button"
                          onClick={() => startEditResponse(resp)}
                          className="text-brand-accent hover:underline font-bold cursor-pointer"
                        >
                          編集
                        </button>
                        <span className="text-gray-350">/</span>
                        <button
                          type="button"
                          onClick={() => {
                            if (confirm(`${resp.name}さんの回答を削除しますか？`)) {
                              onDeleteResponse(resp.id);
                            }
                          }}
                          className="text-brand-danger hover:underline font-bold cursor-pointer"
                        >
                          削除
                        </button>
                      </div>
                    </div>
                  </th>
                ))}

                {event.responses.length === 0 && (
                  <th className="py-3 px-3.5 text-center text-gray-400 font-semibold italic text-xs">
                    回答者はいません
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 text-sm">
              {event.candidates.map((cand) => {
                const scoreObj = candidateScores.find((s) => s.candidateId === cand.id);
                const isBest = hasResponses && scoreObj && scoreObj.candidateId === highestScoreObj.candidateId && highestScoreObj.score > 0;
                const isFinalCandidate = event.finalizedCandidateId === cand.id;

                return (
                  <tr 
                    key={cand.id} 
                    className={`hover:bg-slate-50/50 transition-colors ${
                      isFinalCandidate ? 'bg-emerald-50/20' : ''
                    }`}
                  >
                    {/* 日時表記 */}
                    <td className="py-3 px-3.5 sticky left-0 bg-white group border-r border-gray-200">
                      <div className="flex items-center gap-2">
                        {isBest && (
                          <div className="p-1 bg-amber-50 text-amber-700 rounded-full border border-amber-200 shrink-0" title="オススメ日程">
                            <Award className="h-4 w-4 fill-amber-300" />
                          </div>
                        )}
                        <div>
                          <div className="font-bold text-gray-900 flex items-center gap-1.5">
                            <span className="text-sm">{formatJapaneseDate(cand.date)}</span>
                            {isFinalCandidate && (
                              <span className="text-[10px] px-1.5 py-0.5 bg-brand-success text-white rounded font-bold shrink-0">
                                決定
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-gray-500 font-semibold mt-0.5">
                            {cand.startTime} 〜 {cand.endTime}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* スコア・人数内訳 */}
                    <td className="py-3 px-3.5 text-center bg-slate-50/20 border-r border-gray-200 font-mono">
                      {scoreObj ? (
                        <div>
                          <div className="font-black text-gray-900 text-sm">
                            計 {scoreObj.score}点
                          </div>
                          <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-gray-400 mt-1 leading-none">
                            <span className="text-brand-success">◯{scoreObj.yesCount}</span>
                            <span>|</span>
                            <span className="text-brand-warning">△{scoreObj.maybeCount}</span>
                            <span>|</span>
                            <span className="text-brand-danger">✕{scoreObj.noCount}</span>
                          </div>
                        </div>
                      ) : (
                        <span className="text-sm text-gray-300">-</span>
                      )}
                    </td>

                    {/* 各回答セクション */}
                    {event.responses.map((resp) => {
                      const choice = resp.choices[cand.id] || 'no';
                      
                      return (
                        <td key={resp.id} className="py-2.5 px-2 text-center border-r border-gray-150">
                          <div className="flex justify-center">
                            {choice === 'yes' && (
                              <span className="h-7 w-7 bg-brand-success/15 text-brand-success rounded-full flex items-center justify-center font-bold text-sm" title="◯">
                                ◯
                              </span>
                            )}
                            {choice === 'maybe' && (
                              <span className="h-7 w-7 bg-brand-warning/15 text-brand-warning rounded-full flex items-center justify-center font-bold text-sm" title="△">
                                △
                              </span>
                            )}
                            {choice === 'no' && (
                              <span className="h-7 w-7 bg-brand-danger/10 text-brand-danger rounded-full flex items-center justify-center font-bold text-sm" title="✕">
                                ✕
                              </span>
                            )}
                          </div>
                        </td>
                      );
                    })}

                    {event.responses.length === 0 && (
                      <td className="py-2.5 px-2 text-center text-gray-300">-</td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* コメント一覧 */}
        {hasResponses && (
          <div id="comments-section" className="mt-6 pt-5 border-t border-gray-150">
            <h3 className="text-sm font-bold text-gray-700 flex items-center gap-1.5 mb-3">
              <MessageSquare className="h-4 w-4 text-brand-accent" />
              回答メッセージ
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {event.responses
                .filter((r) => r.comment && r.comment.trim())
                .map((resp) => (
                  <div key={resp.id} className="bg-slate-50 p-3.5 rounded-lg border border-gray-250">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-bold text-sm text-gray-850">{resp.name}</span>
                      <span className="text-[10px] text-gray-400 font-semibold">
                        {new Date(resp.updatedAt).toLocaleDateString('ja-JP', {
                          month: 'numeric',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-sm text-gray-650 leading-relaxed whitespace-pre-wrap">
                      {resp.comment}
                    </p>
                  </div>
                ))}
              {event.responses.filter((r) => r.comment && r.comment.trim()).length === 0 && (
                <p className="text-xs text-gray-400 italic">記述された一言はありません。</p>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div id="event-detail-container" className="max-w-6xl mx-auto py-6 px-3 sm:px-6 space-y-6">
      <AnimatePresence>
        {showSuccessToast && (
          <motion.div
            initial={{ opacity: 0, y: -50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="fixed top-6 left-1/2 -translate-x-1/2 z-50 bg-gradient-to-r from-emerald-600 to-indigo-605 text-white px-6 py-4 rounded-full shadow-lg flex items-center gap-3 border border-emerald-400 max-w-sm sm:max-w-md"
          >
            <PartyPopper className="h-5 w-5 text-amber-300 animate-bounce shrink-0" />
            <div className="text-left">
              <p className="font-bold text-sm leading-snug">{lastSuccessName} さんの回答を受け付けました！🎉</p>
              <p className="text-[11px] text-emerald-100 font-medium">ご協力ありがとうございます。素晴らしい調整になりますように！</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {renderHeaderSection()}
      {renderResponseFormSection()}
      {renderAggregateSection()}
    </div>
  );
}
