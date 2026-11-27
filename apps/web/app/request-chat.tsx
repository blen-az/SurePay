'use client';

import { MessageCircle, RefreshCw, Send } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { errorMessage, formatTime, messageLimit, messagePageSize, type RequestMessage, type requestApi } from '@nps/shared';

interface ChatProps {
  api: ReturnType<typeof requestApi>;
  requestId: string;
  applicantId: string;
  viewerId: string;
}

export default function RequestChat({ api, requestId, applicantId, viewerId }: ChatProps) {
  const [messages, setMessages] = useState<RequestMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [older, setOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [sending, setSending] = useState(false);
  const [readError, setReadError] = useState('');
  const [sendError, setSendError] = useState('');
  const thread = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  const pendingKey = useRef('');
  const inFlight = useRef(false);
  const newestId = useRef<number | null>(null);
  const refreshing = useRef<Promise<void> | null>(null);
  const olderScroll = useRef<number | null>(null);

  const merge = useCallback((page: RequestMessage[]) => {
    setMessages(previous => {
      const known = new Map(previous.map(message => [message.id, message]));
      for (const message of page) known.set(message.id, message);
      return known.size === previous.length ? previous : [...known.values()].sort((a, b) => a.id - b.id);
    });
  }, []);

  const refresh = useCallback(() => {
    if (refreshing.current) return refreshing.current;
    const load = async () => {
      try {
        let page = await api.messages(requestId);
        const latest = page[0]?.id ?? 0;
        const previous = newestId.current;
        if (previous === null) setOlder(page.length === messagePageSize);
        const received = [...page];
        // Catch up without leaving a gap after the tab has been in the background.
        while (previous !== null && page.length === messagePageSize && page.at(-1)!.id > previous) {
          page = await api.messages(requestId, page.at(-1)!.id);
          received.push(...page);
        }
        merge(received);
        newestId.current = latest;
        setReadError('');
        setLoaded(true);
      } catch (failure) {
        setReadError(errorMessage(failure));
      } finally {
        refreshing.current = null;
      }
    };
    refreshing.current = load();
    return refreshing.current;
  }, [api, requestId, merge]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      if (!document.hidden) void refresh();
    }, 5000);
    const onVisible = () => { if (!document.hidden) void refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  useEffect(() => {
    const list = thread.current;
    if (!list) return;
    if (olderScroll.current !== null) {
      list.scrollTop += list.scrollHeight - olderScroll.current;
      olderScroll.current = null;
    } else if (followLatest.current) {
      list.scrollTop = list.scrollHeight;
    }
  }, [messages]);

  async function loadOlder() {
    if (loadingOlder || !messages.length) return;
    setLoadingOlder(true);
    try {
      const page = await api.messages(requestId, messages[0].id);
      olderScroll.current = thread.current?.scrollHeight ?? null;
      merge(page);
      setOlder(page.length === messagePageSize);
      setReadError('');
    } catch (failure) {
      setReadError(errorMessage(failure));
    } finally {
      setLoadingOlder(false);
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !draft.trim()) return;
    inFlight.current = true;
    setSending(true);
    setSendError('');
    try {
      pendingKey.current ||= crypto.randomUUID();
      await api.sendMessage(requestId, pendingKey.current, draft);
      pendingKey.current = '';
      setDraft('');
      followLatest.current = true;
      await refreshing.current;
      await refresh();
    } catch (failure) {
      setSendError(errorMessage(failure));
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }

  return <section className="panel request-chat" aria-labelledby="conversation-heading">
    <div className="conversation-heading">
      <span className="section-icon"><MessageCircle size={20} /></span>
      <h2 id="conversation-heading" tabIndex={-1}>Conversation</h2>
      <button className="icon-button" type="button" aria-label="Refresh conversation" onClick={refresh}><RefreshCw size={15} /></button>
    </div>
    {readError && <p className="chat-error" role="status">Couldn’t load messages. <button className="text-button" onClick={refresh}>Try again</button></p>}
    <div className="chat-thread" ref={thread} role="log" aria-label="Request messages" onScroll={event => {
      const list = event.currentTarget;
      followLatest.current = list.scrollHeight - list.clientHeight - list.scrollTop < 32;
    }}>
      {older && <button className="text-button older-messages" disabled={loadingOlder} onClick={loadOlder}>Load earlier messages</button>}
      {!loaded && !readError && <p className="chat-empty">Loading conversation…</p>}
      {loaded && !messages.length && <p className="chat-empty">No messages yet. Send a message about this request to start the conversation.</p>}
      {messages.map(message => {
        const own = message.sender_id === viewerId;
        return <div key={message.id} className={own ? 'chat-message own' : 'chat-message'}>
          <div className="chat-byline"><strong>{own ? 'You' : message.sender_id === applicantId ? 'Applicant' : 'SurePay support'}</strong>
            <time dateTime={message.created_at}>{formatTime(message.created_at)}</time></div>
          <p>{message.body}</p>
        </div>;
      })}
    </div>
    <form className="chat-composer" onSubmit={send}>
      {sendError && <p className="chat-error" role="alert">{sendError}</p>}
      <label htmlFor="request-message">Message</label>
      <textarea id="request-message" placeholder="Write a message…" rows={3} maxLength={messageLimit}
        value={draft} disabled={sending} onChange={event => {
          pendingKey.current = '';
          setDraft(event.target.value);
        }} />
      <div className="chat-actions"><small>{draft.length.toLocaleString()} / {messageLimit.toLocaleString()}</small>
        <button className="primary compact" disabled={sending || !draft.trim()}>{sending ? 'Sending…' : 'Send message'}<Send size={15} /></button></div>
    </form>
  </section>;
}
