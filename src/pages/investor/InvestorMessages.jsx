import './InvestorMessages.css';
import { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { FiSend, FiMessageSquare, FiPlus } from 'react-icons/fi';
import { investorService } from '../../services/api';
import toast from 'react-hot-toast';
import RichComposer from '../../components/RichComposer';
import RichText from '../../components/RichText';
import {
  makeClientToken, replyDepartment, upsertMessage, conversationStatusLabel, receiptLabel, sameThread, sendErrorMessage,
} from '../../utils/messaging';

const POLL_MS = 20000;   // quiet refresh while the page is open and visible, so a reply appears without a manual reload

export default function InvestorMessages() {
  const [params]                      = useSearchParams();
  const [thread, setThread]           = useState([]);
  const [loading, setLoading]         = useState(true);
  const [sending, setSending]         = useState(false);
  const [body, setBody]               = useState('');   // formatted message (HTML)
  const [bodyText, setBodyText]       = useState('');   // plain-text form (empty check)
  const [subject, setSubject]         = useState('');
  const [department, setDepartment]   = useState(params.get('to') === 'financial' ? 'financial' : 'admin');
  const [showCompose, setShowCompose] = useState(false);
  const [unread, setUnread]           = useState(0);
  const [agent, setAgent]             = useState(null);
  const [finStatus, setFinStatus]     = useState('none');
  const bottomRef                     = useRef(null);
  const tokenRef                      = useRef(makeClientToken());   // one key per send attempt; renewed only after a confirmed send
  const lastCount                     = useRef(0);

  const fetchThread = useCallback((silent = false) => {
    investorService.getMessages()
      .then(res => {
        const rows = res.data?.thread || [];
        setThread(prev => (sameThread(prev, rows) ? prev : rows));
        if (!silent) setUnread(res.data?.unread_count || 0);
        else if (res.data?.unread_count) setUnread(res.data.unread_count);
        setAgent(res.data?.agent || null);
        setFinStatus(res.data?.financial_status || 'none');
        if (!silent && rows.length === 0) setShowCompose(true);
      })
      .catch(() => { if (!silent) toast.error('Could not load messages'); })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchThread(); }, [fetchThread]);
  useEffect(() => {
    const run = () => { if (document.visibilityState !== 'hidden') fetchThread(true); };
    const t = setInterval(run, POLL_MS);
    document.addEventListener('visibilitychange', run);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', run); };
  }, [fetchThread]);
  // Scroll only when something new arrived (not on every quiet poll).
  useEffect(() => {
    if (thread.length !== lastCount.current) { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); lastCount.current = thread.length; }
  }, [thread]);

  // The quick-reply bar continues the conversation the investor is looking at (never silently switches to Support).
  const quickDept = replyDepartment(thread, department);

  const handleSend = async (e) => {
    e?.preventDefault?.();
    if (!bodyText.trim() || sending) return;
    const dept = showCompose ? department : quickDept;
    setSending(true);
    try {
      const res = await investorService.storeMessage({
        subject: showCompose ? (subject || null) : null,
        body_html: body,
        department: dept,
        client_token: tokenRef.current,
      });
      const newMsg = res.data?.data;
      if (newMsg) setThread(prev => upsertMessage(prev, newMsg));
      tokenRef.current = makeClientToken();                       // confirmed: the next send is a new message
      setBody(''); setBodyText(''); setSubject(''); setShowCompose(false);
      if (dept === 'financial') setFinStatus('awaiting_reply');
      toast.success(res.data?.message || 'Message sent!');
    } catch (err) {
      toast.error(sendErrorMessage(err));                          // token kept: pressing Send again cannot duplicate
    } finally { setSending(false); }
  };

  const statusText = conversationStatusLabel(finStatus, 'investor');

  return (
    <div className="inv-page">
      <div className="inv-page__header">
        <div><h1>Messages</h1><p>Private conversation with our Financial Team and support</p></div>
        <button className="btn btn-gold" onClick={() => setShowCompose(v => !v)}>
          <FiPlus size={15} /> New Message
        </button>
      </div>

      <div className="inv-msg-wrap">
        {/* THREAD WINDOW */}
        <div className="inv-msg-thread-box">
          <div className="inv-msg-thread-header">
            <div className="inv-msg-thread-header__icon"><FiMessageSquare size={18} /></div>
            <div>
              <div className="inv-msg-thread-header__title">Correspondence</div>
              <div className="inv-msg-thread-header__sub">
                {agent ? `Your Financial Team agent: ${agent.name}` : 'Support & Financial Team'} • Private
              </div>
            </div>
            {statusText && <span className={`inv-msg-status inv-msg-status--${finStatus}`} data-testid="conversation-status">{statusText}</span>}
            {unread > 0 && <span className="inv-msg-unread-pill">{unread} new</span>}
          </div>

          <div className="inv-msg-thread-body" aria-live="polite">
            {loading ? (
              <div className="inv-msg-loading">
                <div className="inv-msg-loading__dot"/><div className="inv-msg-loading__dot"/><div className="inv-msg-loading__dot"/>
              </div>
            ) : thread.length === 0 ? (
              <div className="inv-msg-empty">
                <FiMessageSquare size={40}/>
                <p>No messages yet. Send a message to get started.</p>
              </div>
            ) : (
              thread.map((msg, i) => {
                const isFinancial = msg.department === 'financial';
                const mine = msg.from === 'investor';
                const icon = mine ? '' : (isFinancial ? '💼 ' : '🛡️ ');
                const receipt = receiptLabel(msg);
                return (
                  <div key={msg.id ?? i} className={`inv-msg-bubble ${mine ? 'bubble-me' : 'bubble-admin'} ${msg.kind === 'notice' ? 'bubble-notice' : ''} ${msg.was_unread ? 'bubble-new' : ''}`}>
                    <div className="inv-msg-bubble__name">
                      {mine ? 'You' : `${icon}${msg.sender_label || 'Support Team'}`}
                      {msg.kind === 'notice' && <span className="inv-notice-tag">Official Notice</span>}
                      {msg.topic === 'deposit' && <span className="inv-deposit-tag" data-testid="deposit-tag">Deposit{msg.deposit?.reference ? ` · ${msg.deposit.reference}` : ''}</span>}
                    </div>
                    {msg.subject && <div className="inv-msg-bubble__subject">{msg.subject}</div>}
                    <RichText className="inv-msg-bubble__text" html={msg.body_html} text={msg.body} />
                    <div className="inv-msg-bubble__time">
                      {msg.time_ago || msg.created_at}
                      {receipt && ` · ${receipt}`}
                      {!mine && msg.status === 'read' && ' · Read'}
                    </div>
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          {/* Quick reply bar (hidden while the full compose panel is open: both write to the same draft) */}
          {!showCompose && (
            <div className="inv-msg-quick-reply inv-msg-quick-reply--rich">
              {thread.length > 0 && (
                <div className="inv-msg-replying">Replying to the {quickDept === 'financial' ? 'Financial Team' : 'Support Team'}</div>
              )}
              <RichComposer
                value={body}
                onChange={(html, text) => { setBody(html); setBodyText(text); }}
                onSend={handleSend}
                sending={sending}
                placeholder="Type a message…"
                sendLabel="Send"
              />
            </div>
          )}
        </div>

        {/* COMPOSE PANEL */}
        {showCompose && (
          <div className="inv-msg-compose">
            <div className="inv-msg-compose__header">
              <h3>New Message</h3>
              <button className="inv-msg-compose__close" onClick={() => setShowCompose(false)} aria-label="Close">✕</button>
            </div>
            <form onSubmit={handleSend}>
              <div className="form-group">
                <label className="form-label">Send to</label>
                <select className="form-control" value={department} onChange={e => setDepartment(e.target.value)}>
                  <option value="admin">Support Team</option>
                  <option value="financial">Financial Team (deposits &amp; payments)</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Subject <span style={{ color:'var(--gray-400)', fontWeight:400 }}>(optional)</span></label>
                <input className="form-control" placeholder="e.g. Question about my deposit" value={subject} onChange={e => setSubject(e.target.value)}/>
              </div>
              <div className="form-group">
                <label className="form-label">Message</label>
                <RichComposer value={body} onChange={(html, text) => { setBody(html); setBodyText(text); }} onSend={handleSend} sending={sending} hideSend placeholder="Describe your issue or question…" />
              </div>
              {department === 'financial' && (
                <p className="inv-msg-hint">Making a deposit? Start from the <Link to="/investor/deposits">Deposits</Link> page and your enquiry is opened here for you.</p>
              )}
              <div style={{ display:'flex', gap:'0.75rem' }}>
                <button type="button" className="btn btn-ghost" onClick={() => setShowCompose(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={sending || !bodyText.trim()}>
                  {sending ? <span className="spinner"/> : <><FiSend size={14}/> Send Message</>}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
