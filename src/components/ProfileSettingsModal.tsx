import { useState, type ChangeEvent, type FormEvent } from 'react';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
} from 'firebase/auth';
import { Bell, Link2, LogOut, Shield, User, X } from 'lucide-react';
import { auth } from '../lib/firebase';
import { isReservedShortUsername, updateUserProfile } from '../lib/store';
import type { Deal, PublicUser } from '../shared/types';
import { DiscordIcon, DISCORD_INVITE_URL } from './SwiftBrand';
import { UserAvatar } from './UserAvatar';

export interface NotificationPrefs {
  soundNotifications: boolean;
  confirmTwoStep: boolean;
}

interface ProfileSettingsModalProps {
  isOpen: boolean;
  initialTab?: 'profile' | 'settings';
  user: PublicUser;
  deals: Deal[];
  prefs: NotificationPrefs;
  onUpdatePrefs: (next: NotificationPrefs) => void;
  onUserUpdated: (user: PublicUser) => void;
  onSignOut: () => void;
  onClose: () => void;
}

export function ProfileSettingsModal({
  isOpen,
  initialTab = 'profile',
  user,
  deals,
  prefs,
  onUpdatePrefs,
  onUserUpdated,
  onSignOut,
  onClose,
}: ProfileSettingsModalProps) {
  const [topTab, setTopTab] = useState<'profile' | 'settings'>(initialTab);
  const [settingsSection, setSettingsSection] = useState<
    'profile' | 'security' | 'notifications' | 'linked'
  >('profile');

  const [editUsername, setEditUsername] = useState(user.username);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(user.avatarUrl);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  if (!isOpen) return null;

  const hasPasswordProvider = Boolean(
    auth.currentUser?.providerData.some((p) => p.providerId === 'password')
  );

  // Real metrics derived from user's deals
  const completedList = deals.filter((d) => d.status === 'released');
  const totalDeals = completedList.length;
  const totalAmount = completedList.reduce(
    (sum, d) => sum + Number(d.confirmedAmount ?? d.amount ?? 0),
    0
  );
  const largestDeal = completedList.reduce(
    (max, d) => Math.max(max, Number(d.confirmedAmount ?? d.amount ?? 0)),
    0
  );

  const sentDeals = completedList.filter((d) => d.buyerId === user.id);
  const volumeSent = sentDeals.reduce(
    (sum, d) => sum + Number(d.confirmedAmount ?? d.amount ?? 0),
    0
  );

  const receivedDeals = completedList.filter((d) => d.sellerId === user.id);
  const volumeReceived = receivedDeals.reduce(
    (sum, d) => sum + Number(d.confirmedAmount ?? d.amount ?? 0),
    0
  );

  const cancelledOrRefunded = deals.filter(
    (d) => d.status === 'cancelled' || d.status === 'refunded'
  ).length;
  const finishedTotal = totalDeals + cancelledOrRefunded;
  const completionRate =
    finishedTotal > 0 ? Math.round((totalDeals / finishedTotal) * 100) : 0;

  const formatNum = (val: number) =>
    val === 0 ? '0' : val.toLocaleString('en-US', { maximumFractionDigits: 4 });

  const memberSince = (() => {
    const dt = new Date(user.createdAt.replace(' ', 'T') + 'Z');
    if (Number.isNaN(dt.getTime())) return user.createdAt.slice(0, 10);
    return dt.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
  })();

  const handleAvatarFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFeedback({ type: 'err', text: 'Please select a PNG, JPG, or WEBP image.' });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxSide = 256;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setAvatarPreview(canvas.toDataURL('image/webp', 0.85));
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      const updated = await updateUserProfile(user, editUsername, avatarPreview);
      onUserUpdated(updated);
      setFeedback({ type: 'ok', text: 'Profile updated successfully.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update profile.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (newPassword !== confirmPassword) {
      setFeedback({ type: 'err', text: 'New passwords do not match.' });
      return;
    }
    const fbUser = auth.currentUser;
    if (!fbUser || !fbUser.email) {
      setFeedback({ type: 'err', text: 'No active authenticated user.' });
      return;
    }
    setSaving(true);
    try {
      const cred = EmailAuthProvider.credential(fbUser.email, currentPassword);
      await reauthenticateWithCredential(fbUser, cred);
      await updatePassword(fbUser, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setFeedback({ type: 'ok', text: 'Password updated successfully.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Password change failed.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[520px] rounded-xl border border-[#242424] bg-[#0A0A0A] shadow-2xl overflow-hidden text-[#F2F7F4]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header Tabs */}
        <div className="px-4 pt-2 border-b border-[#1E1E1E] flex items-center justify-between bg-[#080808]">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setTopTab('profile');
                setFeedback(null);
              }}
              className={`px-4 py-2 text-xs font-semibold rounded-t-md border-b-2 transition-colors cursor-pointer ${
                topTab === 'profile'
                  ? 'border-[#7CEB7E] bg-[#121212] text-white'
                  : 'border-transparent text-[#8C968E] hover:text-white'
              }`}
            >
              Profile
            </button>
            <button
              type="button"
              onClick={() => {
                setTopTab('settings');
                setFeedback(null);
              }}
              className={`px-4 py-2 text-xs font-semibold rounded-t-md border-b-2 transition-colors cursor-pointer ${
                topTab === 'settings'
                  ? 'border-[#7CEB7E] bg-[#121212] text-white'
                  : 'border-transparent text-[#8C968E] hover:text-white'
              }`}
            >
              Settings
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#8C968E] hover:text-white hover:bg-[#161616] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* PROFILE OVERVIEW TAB */}
        {topTab === 'profile' && (
          <div className="p-6 space-y-5">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="relative">
                  <UserAvatar
                    username={user.username}
                    avatarUrl={user.avatarUrl}
                    size="lg"
                  />
                  <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-[#7CEB7E] ring-2 ring-[#0A0A0A]" />
                </div>
                <div>
                  <div className="text-base font-bold text-white">
                    {user.username}
                  </div>
                  <div className="text-[11px] font-mono text-[#8C968E] flex items-center gap-1 mt-0.5">
                    <span>@{user.username}</span>
                  </div>
                  <div className="text-[11px] text-[#737373] mt-0.5">
                    Member since {memberSince}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#242424] bg-[#080808] text-[11px] text-[#A5AEA7] hover:text-red-300 hover:border-red-500/40 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>

            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-lg border border-[#1E1E1E] bg-[#101010] p-3 text-center">
                  <div className="text-[10px] font-medium text-[#7E8980] uppercase tracking-wider">
                    TOTAL DEALS
                  </div>
                  <div className="text-lg font-bold text-white tabular-nums mt-1">
                    {totalDeals}
                  </div>
                </div>
                <div className="rounded-lg border border-[#1E1E1E] bg-[#101010] p-3 text-center">
                  <div className="text-[10px] font-medium text-[#7E8980] uppercase tracking-wider">
                    VOLUME (COIN)
                  </div>
                  <div className="text-lg font-bold text-white tabular-nums mt-1">
                    {formatNum(totalAmount)}
                  </div>
                </div>
                <div className="rounded-lg border border-[#1E1E1E] bg-[#101010] p-3 text-center">
                  <div className="text-[10px] font-medium text-[#7E8980] uppercase tracking-wider">
                    LARGEST DEAL
                  </div>
                  <div className="text-lg font-bold text-white tabular-nums mt-1">
                    {largestDeal > 0 ? formatNum(largestDeal) : '-'}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-lg border border-[#1E1E1E] bg-[#101010] p-3 text-center">
                  <div className="text-[10px] font-medium text-[#7E8980] uppercase tracking-wider">
                    DEALS SENT
                  </div>
                  <div className="text-lg font-bold text-white tabular-nums mt-1">
                    {sentDeals.length}
                  </div>
                </div>
                <div className="rounded-lg border border-[#1E1E1E] bg-[#101010] p-3 text-center">
                  <div className="text-[10px] font-medium text-[#7E8980] uppercase tracking-wider">
                    VOLUME SENT
                  </div>
                  <div className="text-lg font-bold text-white tabular-nums mt-1">
                    {formatNum(volumeSent)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-lg border border-[#1E1E1E] bg-[#101010] p-3 text-center">
                  <div className="text-[10px] font-medium text-[#7E8980] uppercase tracking-wider">
                    DEALS RECEIVED
                  </div>
                  <div className="text-lg font-bold text-white tabular-nums mt-1">
                    {receivedDeals.length}
                  </div>
                </div>
                <div className="rounded-lg border border-[#1E1E1E] bg-[#101010] p-3 text-center">
                  <div className="text-[10px] font-medium text-[#7E8980] uppercase tracking-wider">
                    VOLUME RECEIVED
                  </div>
                  <div className="text-lg font-bold text-white tabular-nums mt-1">
                    {formatNum(volumeReceived)}
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-[#1E1E1E] bg-[#101010] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-white uppercase tracking-wider">
                  COMPLETION RATE
                </span>
                <span className="font-mono font-semibold text-[#7CEB7E] tabular-nums">
                  {completionRate}%
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-[#1E1E1E] overflow-hidden">
                <div
                  className="h-full bg-[#7CEB7E] rounded-full transition-all"
                  style={{ width: `${completionRate}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#737373] tabular-nums">
                <span>{totalDeals} completed</span>
                <span>{cancelledOrRefunded} cancelled</span>
              </div>
            </div>
          </div>
        )}

        {/* SETTINGS TAB */}
        {topTab === 'settings' && (
          <div className="flex flex-col">
            <div className="flex min-h-[360px]">
              <div className="w-36 shrink-0 border-r border-[#1E1E1E] bg-[#080808] p-2.5 flex flex-col justify-between">
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSettingsSection('profile');
                      setFeedback(null);
                    }}
                    className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      settingsSection === 'profile'
                        ? 'bg-[#181818] text-white'
                        : 'text-[#8C968E] hover:text-white hover:bg-[#121212]'
                    }`}
                  >
                    <User className="w-3.5 h-3.5 text-[#7CEB7E]" />
                    Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSettingsSection('security');
                      setFeedback(null);
                    }}
                    className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      settingsSection === 'security'
                        ? 'bg-[#181818] text-white'
                        : 'text-[#8C968E] hover:text-white hover:bg-[#121212]'
                    }`}
                  >
                    <Shield className="w-3.5 h-3.5 text-[#7CEB7E]" />
                    Security
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSettingsSection('notifications');
                      setFeedback(null);
                    }}
                    className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      settingsSection === 'notifications'
                        ? 'bg-[#181818] text-white'
                        : 'text-[#8C968E] hover:text-white hover:bg-[#121212]'
                    }`}
                  >
                    <Bell className="w-3.5 h-3.5 text-[#7CEB7E]" />
                    Notifications
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSettingsSection('linked');
                      setFeedback(null);
                    }}
                    className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer text-left ${
                      settingsSection === 'linked'
                        ? 'bg-[#181818] text-white'
                        : 'text-[#8C968E] hover:text-white hover:bg-[#121212]'
                    }`}
                  >
                    <Link2 className="w-3.5 h-3.5 text-[#7CEB7E] shrink-0" />
                    <span className="leading-tight">Linked Accounts</span>
                  </button>
                </div>
              </div>

            <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[430px]">
              {feedback && (
                <div
                  className={`rounded-md border px-3 py-2 text-xs ${
                    feedback.type === 'ok'
                      ? 'border-[#7CEB7E]/40 bg-[#7CEB7E]/10 text-[#9BF39A]'
                      : 'border-red-500/40 bg-red-500/10 text-red-200'
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              {settingsSection === 'profile' && (
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="text-sm font-semibold text-white pb-2 border-b border-[#1E1E1E]">
                    Profile
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="rounded-full p-[2px] border border-[#7CEB7E]/60">
                      <UserAvatar
                        username={user.username}
                        avatarUrl={avatarPreview}
                        size="md"
                      />
                    </div>
                    <label className="flex-1 py-2 px-3 rounded-md border border-[#242424] bg-[#080808] hover:border-[#7CEB7E]/60 text-xs font-semibold text-white text-center cursor-pointer transition-colors">
                      Upload photo
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleAvatarFileChange}
                        className="hidden"
                      />
                    </label>
                    {avatarPreview && (
                      <button
                        type="button"
                        onClick={() => setAvatarPreview(null)}
                        className="px-2.5 py-2 rounded-md border border-[#242424] text-[11px] text-[#8C968E] hover:text-red-300 cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#8C968E] mb-1">
                      Username
                    </label>
                    <input
                      type="text"
                      required
                      value={editUsername}
                      onChange={(e) => setEditUsername(e.target.value)}
                      className="w-full rounded-md bg-[#080808] border border-[#242424] px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#7CEB7E]"
                    />
                    {editUsername.trim().replace(/^@/, '').toLowerCase() !== user.username.toLowerCase() &&
                      isReservedShortUsername(editUsername) &&
                      /^[a-zA-Z0-9_]+$/.test(editUsername.trim().replace(/^@/, '')) && (
                        <p className="text-[11px] text-red-300 mt-1">
                          @{editUsername.trim().replace(/^@/, '')} is already taken.
                        </p>
                      )}
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#8C968E] mb-1">
                      Login email
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={user.email}
                      className="w-full rounded-md bg-[#080808] border border-[#1E1E1E] px-3 py-2 text-xs text-[#737373] cursor-not-allowed"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full py-2.5 rounded-md bg-[#5EC25F] hover:bg-[#7CEB7E] text-[#051208] font-semibold text-xs transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {saving ? 'Saving...' : 'Save profile'}
                  </button>
                </form>
              )}

              {settingsSection === 'security' && (
                hasPasswordProvider ? (
                  <form onSubmit={handleChangePassword} className="space-y-3.5">
                    <div className="text-sm font-semibold text-white pb-2 border-b border-[#1E1E1E]">
                      Security
                    </div>
                    <div className="text-[11px] font-semibold text-[#8C968E] uppercase tracking-wider">
                      CHANGE PASSWORD
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#8C968E] mb-1">
                        Current password
                      </label>
                      <input
                        type="password"
                        required
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Enter current password"
                        className="w-full rounded-md bg-[#080808] border border-[#242424] px-3 py-2 text-xs text-white placeholder-[#5A655D] focus:outline-none focus:border-[#7CEB7E]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#8C968E] mb-1">
                        New password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Enter new password"
                        className="w-full rounded-md bg-[#080808] border border-[#242424] px-3 py-2 text-xs text-white placeholder-[#5A655D] focus:outline-none focus:border-[#7CEB7E]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#8C968E] mb-1">
                        Confirm new password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repeat new password"
                        className="w-full rounded-md bg-[#080808] border border-[#242424] px-3 py-2 text-xs text-white placeholder-[#5A655D] focus:outline-none focus:border-[#7CEB7E]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={saving}
                      className="w-full py-2.5 rounded-md bg-[#5EC25F] hover:bg-[#7CEB7E] text-[#051208] font-semibold text-xs transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {saving ? 'Updating...' : 'Update password'}
                    </button>
                  </form>
                ) : (
                  <div className="space-y-3">
                    <div className="text-sm font-semibold text-white pb-2 border-b border-[#1E1E1E]">
                      Security
                    </div>
                    <div className="rounded-lg border border-[#1E1E1E] bg-[#080808] p-3.5 text-xs text-[#A5AEA7] leading-relaxed">
                      Your SWIFT account is signed in via Google ({user.email}). Manage your password and 2-step verification inside your Google Account settings.
                    </div>
                  </div>
                )
              )}

              {settingsSection === 'notifications' && (
                <div className="space-y-4">
                  <div className="text-sm font-semibold text-white pb-2 border-b border-[#1E1E1E]">
                    Notifications
                  </div>

                  <div className="flex items-start justify-between gap-4 py-1">
                    <div>
                      <div className="text-xs font-semibold text-white">
                        Sound notifications
                      </div>
                      <p className="text-[11px] text-[#8C968E] mt-0.5 leading-relaxed">
                        Play audio alerts for payment received and new chat messages.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={prefs.soundNotifications}
                      onClick={() =>
                        onUpdatePrefs({
                          ...prefs,
                          soundNotifications: !prefs.soundNotifications,
                        })
                      }
                      className={`w-10 h-5.5 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
                        prefs.soundNotifications ? 'bg-[#7CEB7E]' : 'bg-[#242424]'
                      }`}
                    >
                      <span
                        className={`block w-4.5 h-4.5 rounded-full transition-transform ${
                          prefs.soundNotifications
                            ? 'translate-x-4.5 bg-white'
                            : 'translate-x-0 bg-white'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex items-start justify-between gap-4 pt-3 border-t border-[#1E1E1E]">
                    <div>
                      <div className="text-xs font-semibold text-white">
                        Confirm two-step
                      </div>
                      <p className="text-[11px] text-[#8C968E] mt-0.5 leading-relaxed">
                        Important deal actions show a short wait and a second confirmation before running. Disable at your own risk.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={prefs.confirmTwoStep}
                      onClick={() =>
                        onUpdatePrefs({
                          ...prefs,
                          confirmTwoStep: !prefs.confirmTwoStep,
                        })
                      }
                      className={`w-10 h-5.5 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
                        prefs.confirmTwoStep ? 'bg-[#7CEB7E]' : 'bg-[#242424]'
                      }`}
                    >
                      <span
                        className={`block w-4.5 h-4.5 rounded-full transition-transform ${
                          prefs.confirmTwoStep
                            ? 'translate-x-4.5 bg-white'
                            : 'translate-x-0 bg-white'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              )}

              {settingsSection === 'linked' && (
                <div className="space-y-4">
                  <div className="text-sm font-semibold text-white pb-2 border-b border-[#1E1E1E]">
                    Linked Accounts
                  </div>

                  <div className="rounded-lg border border-[#1E1E1E] bg-[#080808] p-3.5 space-y-1">
                    <div className="text-[11px] text-[#7E8980]">Primary Email</div>
                    <div className="text-xs font-medium text-white">{user.email}</div>
                  </div>

                  <div className="rounded-lg border border-[#1E1E1E] bg-[#080808] p-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="w-8 h-8 rounded-lg bg-[#5865F2]/20 text-[#7289DA] flex items-center justify-center shrink-0">
                        <DiscordIcon size={16} />
                      </span>
                      <div>
                        <div className="text-xs font-semibold text-white">
                          SWIFT Community Discord
                        </div>
                        <div className="text-[11px] text-[#8C968E]">
                          discord.com/invite/swiftmm
                        </div>
                      </div>
                    </div>
                    <a
                      href={DISCORD_INVITE_URL}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-md bg-[#141414] border border-[#242424] text-[11px] font-semibold text-[#7CEB7E] hover:border-[#7CEB7E]/60"
                    >
                      Open
                    </a>
                  </div>
                </div>
              )}
              </div>
            </div>

            <div className="px-5 py-3 border-t border-[#1E1E1E] bg-[#080808] flex items-center justify-between gap-3">
              <div className="text-[11px] text-[#7E8980] truncate">
                Signed in as <span className="font-mono text-white">@{user.username}</span>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md border border-red-500/35 bg-red-500/10 text-xs font-semibold text-red-300 hover:bg-red-500/20 hover:border-red-500/50 transition-colors cursor-pointer shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
