import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { ScheduleEvent, Response, CandidateDate } from './src/types.js';

// 簡易ファイルデータベースファイルパス
const DB_FILE = path.join(process.cwd(), 'database.json');

// データベースの読み込み・保存ヘルパー
function loadDatabase(): Record<string, ScheduleEvent> {
  try {
    if (fs.existsSync(DB_FILE)) {
      const data = fs.readFileSync(DB_FILE, 'utf8');
      return JSON.parse(data);
    }
  } catch (error) {
    console.error('Failed to load database:', error);
  }
  return {};
}

function saveDatabase(db: Record<string, ScheduleEvent>) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
  } catch (error) {
    console.error('Failed to save database:', error);
  }
}

async function startServer() {
  const app = express();
  const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3000;

  app.use(express.json());

  // APIルート
  // 1. 新規イベント作成
  app.post('/api/events', (req, res) => {
    try {
      const { title, description, candidates } = req.body;
      if (!title || !candidates || !Array.isArray(candidates) || candidates.length === 0) {
        return res.status(400).json({ error: 'イベント名、および候補日程は必須項目です。' });
      }

      const db = loadDatabase();
      const id = Math.random().toString(36).substring(2, 11);

      const formattedCandidates: CandidateDate[] = candidates.map((c: any, index: number) => {
        const id = `cand_${index}_${Math.random().toString(36).substring(2, 6)}`;
        return {
          id,
          dateTimeStr: c.dateTimeStr,
          date: c.date,
          startTime: c.startTime,
          endTime: c.endTime,
        };
      });

      const newEvent: ScheduleEvent = {
        id,
        title,
        description: description || '',
        candidates: formattedCandidates,
        responses: [],
        finalizedCandidateId: null,
        createdAt: new Date().toISOString(),
      };

      db[id] = newEvent;
      saveDatabase(db);

      res.status(201).json(newEvent);
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: 'サーバーエラーが発生しました。' });
    }
  });

  // 2. イベント詳細取得
  app.get('/api/events/:id', (req, res) => {
    const { id } = req.params;
    const db = loadDatabase();
    const event = db[id];

    if (!event) {
      return res.status(404).json({ error: 'イベントが見つかりません。' });
    }

    res.json(event);
  });

  // 3. イベント回答の追加・更新
  app.post('/api/events/:id/responses', (req, res) => {
    const { id } = req.params;
    const { responseId, name, choices, comment } = req.body;

    if (!name || !choices) {
      return res.status(400).json({ error: '回答者名、および日程の選択は必須項目です。' });
    }

    const db = loadDatabase();
    const event = db[id];

    if (!event) {
      return res.status(404).json({ error: 'イベントが見つかりません。' });
    }

    const matchedResponseIndex = event.responses.findIndex(
      (r) => (responseId && r.id === responseId) || (!responseId && r.name === name)
    );

    const now = new Date().toISOString();

    if (matchedResponseIndex >= 0) {
      // 更新
      event.responses[matchedResponseIndex] = {
        ...event.responses[matchedResponseIndex],
        name,
        choices,
        comment: comment || '',
        updatedAt: now,
      };
    } else {
      // 新規回答追加
      const newResponseId = responseId || `resp_${Math.random().toString(36).substring(2, 11)}`;
      const newResponse: Response = {
        id: newResponseId,
        name,
        choices,
        comment: comment || '',
        updatedAt: now,
      };
      event.responses.push(newResponse);
    }

    db[id] = event;
    saveDatabase(db);

    res.json(event);
  });

  // 4. イベント回答の削除
  app.delete('/api/events/:id/responses/:responseId', (req, res) => {
    const { id, responseId } = req.params;
    const db = loadDatabase();
    const event = db[id];

    if (!event) {
      return res.status(404).json({ error: 'イベントが見つかりません。' });
    }

    const initialLength = event.responses.length;
    event.responses = event.responses.filter((r) => r.id !== responseId);

    if (event.responses.length === initialLength) {
      return res.status(404).json({ error: '回答が見つかりません。' });
    }

    db[id] = event;
    saveDatabase(db);

    res.json(event);
  });

  // 5. 日程決定
  app.post('/api/events/:id/finalize', (req, res) => {
    const { id } = req.params;
    const { finalizedCandidateId } = req.body;

    const db = loadDatabase();
    const event = db[id];

    if (!event) {
      return res.status(404).json({ error: 'イベントが見つかりません。' });
    }

    event.finalizedCandidateId = finalizedCandidateId || null;
    db[id] = event;
    saveDatabase(db);

    res.json(event);
  });

  // Viteミドルウェアの設定（開発環境のみ）
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // 本番環境時はビルド済みの静的ファイルを配信
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
