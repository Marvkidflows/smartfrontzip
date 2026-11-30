// LOCATION: src/components/FinancialChat.jsx
//
// Compact in-dashboard chat with the Financial Team, used on the deposit page. It is a VIEW of the EXISTING investor conversation
// (same /investor-investment/messages API and `messages` table as the Messages page) - not a second messaging system - so whatever is
// said here is also in Messages, and the other way round. Shows only the Financial Team's side of the thread.
import { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { FiMessageSquare } from 'react-icons/fi';
import toast from 'react-hot-toast';
import { investorService } from '../services/api';
import RichComposer from './RichComposer';
import RichText from './RichText';
import {
  makeClientToken, financialOnly, upsertMessage, conversationStatusLabel, receiptLabel, sameThread, sendErrorMessage,
} from '../utils/messaging';
import '../pages/investor/InvestorMessages.css';

const POLL_MS = 15000;

export default function FinancialChat({ depositId = null, reference = '' }) {
  const [thread, setThread]     = useState([]);
  const [loading, setLoading]   = useState(true);
  const [sending, setSending]   = useState(false);
  const [body, setBody]         = useState('');
  const [bodyText, setBodyText] = useState('');
  const [agent, setAgent]       = useState(null);
  const [status, setStatus]     = useState('none');
  const bottomRef = useRef(null);
  const tokenRef  = useRef(makeClientToken());
  const lastCount = useRef(0);

  const load = useCallback((silent = false) => {
    investorService.getMessages()
      .then(res => {
        const rows = financialOnly(res.data?.thread || []);
        setThread(prev => (sameThread(prev, rows) ? prev : rows));
        setAgent(res.data?.agent || null);
        setStatus(res.data?.financial_status || 'none');
      })
      .catch(() => { if (!silent) toast.error('Could not load your conversation'); })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const run = () => { if (document.visibilityState !== 'hidden') load(true); };
    const t = setInterval(run, POLL_MS);
    document.addEventListener('visibilitychange', run);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', run); };
  }, [load]);
  useEffect(() => {
    if (thread.length !== lastCount.current) { bottomRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); lastCount.current = thread.length; }
  }, [thread]);

  const send = async (e) => {
    e?.preventDefault?.();
    if (!bodyText.trim() || sending) return;
    setSending(true);
    try {
      const res = await investorService.storeMessage({
        body_html: body, department: 'financial', client_token: tokenRef.current,
        ...(depositId ? { deposit_id: depositId, topic: 'deposit' } : {}),
      });
      if (res.data?.data) setThread(prev => upsertMessage(prev, res.data.data));
      tokenRef.current = makeClientToken();
      setBody(''); setBodyText(''); setStatus('awaiting_reply');
    } catch (err) {
      toast.error(sendErrorMessage(err));
    } finally { setSending(false); }
  };

  const statusText = conversationStatusLabel(status, 'investor');

  return (
    <section className="inv-msg-thread-box fin-chat" aria-label="Conversation with the Financial Team" data-testid="financial-chat">
      <div className="inv-msg-thread-header">
        <div className="inv-msg-thread-header__icon"><FiMessageSquare size={18} /></div>
        <div>
          <div className="inv-msg-thread-header__title">Financial Team</div>
          <div className="inv-msg-thread-header__sub">{agent ? `Your agent: ${agent.name}` : 'Deposit instructions & questions'} • Private</div>
        </div>
        {statusText && <span className={`inv-msg-status inv-msg-status--${status}`}>{statusText}</span>}
      </div>

      <div className="inv-msg-thread-body fin-chat__body" aria-live="polite">
        {loading ? (
          <div className="inv-msg-loading"><div className="inv-msg-loading__dot"/><div className="inv-msg-loading__dot"/><div className="inv-msg-loading__dot"/></div>
        ) : thread.length === 0 ? (
          <div className="inv-msg-empty"><p>No messages yet. Ask the Financial Team how to pay{reference ? ` for ${reference}` : ''}.</p></div>
        ) : thread.map((m, i) => {
          const mine = m.from === 'investor';
          const receipt = receiptLabel(m);
          return (
            <div key={m.id ?? i} className={`inv-msg-bubble ${mine ? 'bubble-me' : 'bubble-admin'} ${m.was_unread ? 'bubble-new' : ''}`}>
              <div className="inv-msg-bubble__name">
                {mine ? 'You' : `💼 ${m.sender_label || 'Financial Team'}`}
                {m.topic === 'deposit' && m.deposit?.reference && <span className="inv-deposit-tag">{m.deposit.reference}</span>}
              </div>
              {m.subject && <div className="inv-msg-bubble__subject">{m.subject}</div>}
              <RichText className="inv-msg-bubble__text" html={m.body_html} text={m.body} />
              <div className="inv-msg-bubble__time">{m.time_ago || m.created_at}{receipt && ` · ${receipt}`}</div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <div className="inv-msg-quick-reply inv-msg-quick-reply--rich">
        <RichComposer
          value={body}
          onChange={(html, text) => { setBody(html); setBodyText(text); }}
          onSend={send}
          sending={sending}
          placeholder="Ask about payment details or send an update…"
          sendLabel="Send"
        />
      </div>
      <div className="fin-chat__foot">
        You will be notified here when the Financial Team replies. <Link to="/investor/messages?to=financial">Open full Messages</Link>
      </div>
    </section>
  );
}
