import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/app/App';
import { useProfileStore } from '@/stores/profileStore';
import { deactivateProfileData } from '@/services/storage/profileSession';

/**
 * First-launch smoke test in jsdom: no backend, no credentials, fetch stubbed to throw.
 */
describe('offline first launch', () => {
  beforeEach(() => {
    deactivateProfileData();
    useProfileStore.setState({ profiles: [], lastProfileId: null, activeProfileId: null });
    localStorage.setItem('wellmind_permissions_requested', 'true');
    window.history.pushState({}, '', '/');
  });

  it('creates a local profile, skips PIN, completes onboarding and reaches Home', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText(/Offline edition: no account or internet needed/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/create your profile/i), 'Aina');
    await user.click(screen.getByRole('button', { name: /start your journey/i }));

    // Optional PIN step
    await user.click(await screen.findByRole('button', { name: /skip for now/i }));

    // Onboarding slides, then the name step (pre-filled from the profile)
    await screen.findByText('Welcome to WellMind');
    await user.click(screen.getByRole('button', { name: /continue/i }));
    await screen.findByText('Your Privacy Matters');
    expect(screen.getByText(/keeps your profile and wellness data on this device only/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /continue/i }));
    await screen.findByText('Small Steps, Big Impact');
    await user.click(screen.getByRole('button', { name: /get started/i }));
    const nameInput = await screen.findByPlaceholderText('Enter your name');
    expect(nameInput).toHaveValue('Aina');
    await user.click(screen.getByRole('button', { name: /let's begin/i }));

    await waitFor(() => expect(screen.getByText(/Aina/)).toBeInTheDocument());
    expect(await screen.findByRole('link', { name: /support/i })).toBeInTheDocument();
    expect(useProfileStore.getState().profiles[0].onboardingCompleted).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('remembers "Skip for now" on the first-launch notification prompt', async () => {
    localStorage.removeItem('wellmind_permissions_requested');
    vi.stubGlobal('Notification', Object.assign(function Notification() {}, { permission: 'default', requestPermission: async () => 'default' }));
    const user = userEvent.setup();
    const first = render(<App />);
    expect(await screen.findByText('Allow WellMind access')).toBeInTheDocument();
    expect(screen.queryByText(/camera|microphone/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /skip for now/i }));
    first.unmount();

    render(<App />);
    await screen.findByText(/Offline edition: no account or internet needed/i);
    expect(screen.queryByText('Allow WellMind access')).not.toBeInTheDocument();
  });

  it('asks for the PIN again after a restart', async () => {
    const created = await useProfileStore.getState().createProfile('Locked user');
    await useProfileStore.getState().setPin('135790');
    useProfileStore.getState().updateProfile({ onboardingCompleted: true, pinPromptSeen: true });
    useProfileStore.getState().lock();

    render(<App />);
    expect(await screen.findByText(/welcome back, locked user/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/6-digit pin/i)).toBeInTheDocument();
    expect(useProfileStore.getState().activeProfileId).toBeNull();
    expect(created.id).toBeTruthy();
  });
});
