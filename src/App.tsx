import React, { useState, useEffect } from 'react';
import { ScheduleEvent, CandidateDate, ChoiceType } from './types';
import EventCreate from './components/EventCreate';
import EventDetail from './components/EventDetail';
import { CalendarDays, AlertCircle, Smile } from 'lucide-react';

export default function App() {
  const [currentEvent, setCurrentEvent] = useState<ScheduleEvent | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [apiLoading, setApiLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // URLパスからEventIDを取得
  // URLの形が https://.../someId のように末尾がIDの場合に対応
  const getEventIdFromUrl = (): string | null => {
    const path = window.location.pathname;
    const parts = path.split('/').filter(p => p.length > 0);
    if (parts.length > 0) {
      // APIエンドポイントなどの特殊パスは除外
      const id = parts[0];
      if (id !== 'api' && id !== 'auth' && id.length > 3) {
        return id;
      }
    }
    
    // Hashフォールバック (http://localhost:3000/#/event/someId)
    const hash = window.location.hash;
    if (hash) {
      if (hash.startsWith('#/event/')) {
        return hash.replace('#/event/', '');
      } else if (hash.startsWith('#/')) {
        return hash.replace('#/', '');
      }
    }

    return null;
  };

  const [eventId, setEventId] = useState<string | null>(getEventIdFromUrl());

  // URLの変更を監視してルーティング
  useEffect(() => {
    const handlePopState = () => {
      setEventId(getEventIdFromUrl());
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handlePopState);
    };
  }, []);

  // Event ID に基づいて、サーバーからイベント情報をロードする
  useEffect(() => {
    if (!eventId) {
      setCurrentEvent(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    fetch(`/api/events/${eventId}`)
      .then((res) => {
        if (!res.ok) {
          throw new Error('イベント情報の取得に失敗しました。イベントが存在しないか、URLが正しくありません。');
        }
        return res.json();
      })
      .then((data: ScheduleEvent) => {
        setCurrentEvent(data);
      })
      .catch((err) => {
        console.error(err);
        setErrorMsg(err.message || '読み込み中に予期せぬエラーが発生しました。');
        // 存在しないイベントだった場合はURLのIDを取り除くかリセットする
      })
      .finally(() => {
        setLoading(false);
      });
  }, [eventId]);

  // 新規イベント作成
  const handleCreateEvent = async (
    title: string,
    description: string,
    candidates: Omit<CandidateDate, 'id'>[]
  ) => {
    setApiLoading(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, description, candidates }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'イベント作成に失敗しました。');
      }

      const newEvent: ScheduleEvent = await res.json();
      setCurrentEvent(newEvent);
      setEventId(newEvent.id);

      // URLを更新して詳細ページにする(プッシュステート)
      window.history.pushState(null, '', `/${newEvent.id}`);
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'イベントの作成に失敗しました。');
    } finally {
      setApiLoading(false);
    }
  };

  // 個人都合（レスポンス）の追加・更新
  const handleAddResponse = async (
    name: string,
    choices: Record<string, ChoiceType>,
    comment: string,
    responseId?: string
  ) => {
    if (!eventId) return;
    setApiLoading(true);

    try {
      const res = await fetch(`/api/events/${eventId}/responses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ responseId, name, choices, comment }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || '回答の送信に失敗しました。');
      }

      const updatedEvent: ScheduleEvent = await res.json();
      setCurrentEvent(updatedEvent);
    } catch (err: any) {
      console.error(err);
      alert(err.message || '日程回答の保存でエラーが発生しました。');
    } finally {
      setApiLoading(false);
    }
  };

  // 回答の削除
  const handleDeleteResponse = async (responseId: string) => {
    if (!eventId) return;
    setApiLoading(true);

    try {
      const res = await fetch(`/api/events/${eventId}/responses/${responseId}`, {
        method: 'DELETE',
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || '回答の削除に失敗しました。');
      }

      const updatedEvent: ScheduleEvent = await res.json();
      setCurrentEvent(updatedEvent);
    } catch (err: any) {
      console.error(err);
      alert(err.message || '回答を削除できませんでした。');
    } finally {
      setApiLoading(false);
    }
  };

  // 主催者による日時決定
  const handleFinalizeEvent = async (finalizedCandidateId: string | null) => {
    if (!eventId) return;
    setApiLoading(true);

    try {
      const res = await fetch(`/api/events/${eventId}/finalize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ finalizedCandidateId }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || '日時の確定に失敗しました。');
      }

      const updatedEvent: ScheduleEvent = await res.json();
      setCurrentEvent(updatedEvent);
    } catch (err: any) {
      console.error(err);
      alert(err.message || '日時の確定でエラーが発生しました。');
    } finally {
      setApiLoading(false);
    }
  };

  // ホームに戻る (URLをリセットして作成画面へ)
  const handleBackToHome = () => {
    setEventId(null);
    setCurrentEvent(null);
    window.history.pushState(null, '', '/');
  };

  return (
    <div className="min-h-screen bg-brand-light flex flex-col antialiased">
      
      {/* 簡易トップバー (デジタル庁ダッシュボードライクな信頼性のあるダークネイビー) */}
      <header className="bg-[#001363] text-white py-3 px-4 sm:px-6 sticky top-0 z-45 shadow-sm">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <button 
            type="button"
            onClick={handleBackToHome}
            className="flex items-center gap-2 font-bold text-white group cursor-pointer focus:outline-none"
          >
            <span className="p-1 bg-white/10 group-hover:bg-white/20 text-white rounded transition duration-200">
              <CalendarDays className="h-4.5 w-4.5" />
            </span>
            <span className="tracking-wider text-sm sm:text-base font-semibold">日程調整スマート Dashboard</span>
          </button>
          
          <div className="flex items-center gap-4 text-xs font-medium text-white/80">
            <span className="inline-flex items-center gap-1 bg-white/10 px-2.5 py-1 rounded-sm text-[11px]">
              <Smile className="h-3.5 w-3.5 text-blue-300" />
              ログイン不要
            </span>
          </div>
        </div>
      </header>

      {/* メメインスペース */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-2 sm:px-4">
        {loading ? (
          <div className="flex flex-col items-center justify-center p-12 text-center h-[50vh]">
            <div className="h-8 w-8 border-3 border-brand-accent/20 border-t-brand-accent rounded-full animate-spin"></div>
            <p className="text-xs text-gray-500 font-medium mt-3">データを読み込み中...</p>
          </div>
        ) : errorMsg ? (
          <div className="max-w-md mx-auto my-8 p-6 bg-white border border-gray-200 rounded-md text-center shadow-xs">
            <div className="mx-auto w-10 h-10 bg-red-50 text-brand-danger rounded-full flex items-center justify-center mb-3">
              <AlertCircle className="h-5 w-5" />
            </div>
            <h2 className="text-sm font-bold text-gray-900 border-b border-gray-100 pb-2 mb-2">アクセスエラー</h2>
            <p className="text-xs text-gray-500 leading-relaxed">{errorMsg}</p>
            <button
              type="button"
              onClick={handleBackToHome}
              className="mt-4 px-4 py-2 bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-bold rounded transition cursor-pointer"
            >
              新しくイベントを作成する
            </button>
          </div>
        ) : eventId && currentEvent ? (
          <EventDetail
            event={currentEvent}
            onAddResponse={handleAddResponse}
            onDeleteResponse={handleDeleteResponse}
            onFinalizeEvent={handleFinalizeEvent}
            onBackToHome={handleBackToHome}
            isLoading={apiLoading}
          />
        ) : (
          <EventCreate onCreateEvent={handleCreateEvent} isLoading={apiLoading} />
        )}
      </main>

      {/* フッター */}
      <footer className="bg-white border-t border-gray-200 py-4 text-center text-[11px] text-gray-500 mt-8 shrink-0">
        <p className="font-semibold">© 2026 日程調整スマート | デジタル社会共通の使いやすさを目指して</p>
        <p className="text-[10px] text-gray-400 mt-0.5">※個人情報の登録やログインは一切不要で、すぐに日程調整を始められます。</p>
      </footer>
    </div>
  );
}
