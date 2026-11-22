// D-14 / D-15: the Contact page and the newsletter sign-up must use the real public mailing endpoints, show consent before submitting, and never post to /api/contact.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'node:fs';

vi.mock('../../services/mailingApi', () => ({ publicMailing: { contact: vi.fn(), subscribe: vi.fn() } }));
vi.mock('react-hot-toast', () => ({ default: { error: vi.fn(), success: vi.fn() } }));
import { publicMailing } from '../../services/mailingApi';
import { PublicContactForm, NewsletterSignup } from './MailingForms';

beforeEach(() => vi.clearAllMocks());

describe('public forms (D-14, D-15)', () => {
  it('the newsletter sign-up states consent and the double opt-in before anything is submitted', () => {
    render(<NewsletterSignup />);
    expect(screen.getByText(/agree to receive the SSI newsletter/i)).toBeTruthy();
    expect(screen.getByText(/subscribed only after you click/i)).toBeTruthy();
    expect(publicMailing.subscribe).not.toHaveBeenCalled();
  });

  it('subscribing sends the public_newsletter purpose and the honeypot, and shows the server message', async () => {
    publicMailing.subscribe.mockResolvedValue({ data: { message: 'If the address is valid, a confirmation email is on its way.' } });
    render(<NewsletterSignup />);
    fireEvent.change(screen.getByPlaceholderText('Your email'), { target: { value: 'a@b.test' } });
    fireEvent.click(screen.getByText('Subscribe'));
    await waitFor(() => expect(publicMailing.subscribe).toHaveBeenCalledWith({ email: 'a@b.test', website: '', purposes: ['public_newsletter'] }));
    await screen.findByText(/confirmation email is on its way/i);
  });

  it('the contact form never pre-ticks the newsletter box and submits through publicMailing.contact', async () => {
    publicMailing.contact.mockResolvedValue({ data: {} });
    const { container } = render(<PublicContactForm />);
    expect(container.querySelector('input[type=checkbox]').checked).toBe(false);
    const [name, email] = container.querySelectorAll('input.form-control[required]');
    fireEvent.change(name, { target: { value: 'Test Person' } });
    fireEvent.change(email, { target: { value: 'p@q.test' } });
    fireEvent.change(container.querySelector('textarea'), { target: { value: 'A message that is long enough.' } });
    fireEvent.submit(container.querySelector('form'));
    await waitFor(() => expect(publicMailing.contact).toHaveBeenCalledTimes(1));
    expect(publicMailing.contact.mock.calls[0][0].subscribe_newsletter).toBe(false);
    await screen.findByText(/Thank you/i);
  });

  it('the public Contact page no longer posts to the non-existent /contact route', () => {
    const src = fs.readFileSync('src/pages/public/PublicPages.jsx', 'utf8');
    expect(src).not.toMatch(/api\.post\(\s*['"]\/contact['"]/);
    expect(src).toMatch(/<PublicContactForm\s*\/>/);
  });

  it('the footer mounts the newsletter sign-up', () => {
    const src = fs.readFileSync('src/layouts/PublicLayout.jsx', 'utf8');
    expect(src).toMatch(/<NewsletterSignup\s*\/>/);
  });
});
