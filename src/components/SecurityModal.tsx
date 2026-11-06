import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Lock, Shield, Check, AlertCircle } from 'lucide-react';

interface SecurityModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (password: string, encryptionEnabled: boolean) => void | Promise<void>;
  initialEncryptionEnabled?: boolean;
  hasSavedPassword?: boolean;
}

export const SecurityModal: React.FC<SecurityModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialEncryptionEnabled = false,
  hasSavedPassword = false,
}) => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [encryptionEnabled, setEncryptionEnabled] = useState(initialEncryptionEnabled);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setEncryptionEnabled(initialEncryptionEnabled);
    setPassword('');
    setConfirmPassword('');
    setError(null);
  }, [isOpen, initialEncryptionEnabled]);

  const handleSave = async () => {
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    if (encryptionEnabled && !password && !hasSavedPassword) {
      setError('Set a password to enable encryption');
      return;
    }
    if (password.length > 0 && password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    setIsSaving(true);
    try {
      await onSave(password, encryptionEnabled);
      setIsSaving(false);
      onClose();
    } catch (err) {
      setIsSaving(false);
      const message = err instanceof Error ? err.message : 'Failed to update security';
      setError(message);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-ink/40 backdrop-blur-sm"
          />
          <motion.div 
            initial={{ scale: 0.95, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 20 }}
            className="relative w-full max-w-md bg-paper rounded-3xl shadow-2xl border border-line overflow-hidden"
          >
            <div className="p-6 border-b border-line flex items-center justify-between">
              <h2 className="text-xl font-serif font-bold">Local Access & Privacy</h2>
              <button onClick={onClose} className="p-2 hover:bg-bg rounded-full transition-colors">
                <X size={20} />
              </button>
            </div>

            <div className="p-8 space-y-6">
              <div className="p-4 bg-accent/5 rounded-2xl border border-accent/10 flex gap-4">
                <Shield size={24} className="text-accent shrink-0" />
                <div className="text-xs text-ink/70 leading-relaxed">
                  <p className="font-bold text-accent mb-1">Offline-first protection</p>
                  <p>Your account password controls access to this app. Markdown files remain on this device; this setting does not encrypt files on disk.</p>
                </div>
              </div>

              <div className="flex items-center justify-between p-4 bg-bg rounded-2xl border border-line">
                <div className="flex items-center gap-3">
                  <Lock size={18} className="text-muted" />
                  <span className="text-sm font-medium">Enable local access lock</span>
                </div>
                <button 
                  onClick={() => setEncryptionEnabled(!encryptionEnabled)}
                  className={`w-12 h-6 rounded-full transition-colors relative ${encryptionEnabled ? 'bg-accent' : 'bg-muted/20'}`}
                >
                  <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${encryptionEnabled ? 'left-7' : 'left-1'}`} />
                </button>
              </div>

              {encryptionEnabled && (
                <motion.div 
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  className="space-y-4 pt-4"
                >
                  <div className="space-y-2">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-muted">
                      Account Password {hasSavedPassword ? "(Leave blank to keep current)" : ""}
                    </label>
                    <input 
                      type="password" 
                      value={password}
                      onChange={(e) => { setPassword(e.target.value); setError(null); }}
                      className="w-full bg-bg border border-line rounded-xl px-4 py-3 text-sm outline-none focus:border-accent"
                      placeholder="••••••••"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-muted">Confirm Password</label>
                    <input 
                      type="password" 
                      value={confirmPassword}
                      onChange={(e) => { setConfirmPassword(e.target.value); setError(null); }}
                      className="w-full bg-bg border border-line rounded-xl px-4 py-3 text-sm outline-none focus:border-accent"
                      placeholder="••••••••"
                    />
                  </div>

                  {error && (
                    <div className="flex items-center gap-2 text-red-500 text-xs mt-2">
                      <AlertCircle size={14} />
                      <span>{error}</span>
                    </div>
                  )}
                </motion.div>
              )}
            </div>

            <div className="p-6 bg-bg/50 border-t border-line flex justify-end gap-4">
              <button 
                onClick={onClose}
                className="px-6 py-2 text-sm font-bold uppercase tracking-widest text-muted hover:text-ink transition-colors"
              >
                Cancel
              </button>
              <button 
                onClick={handleSave}
                disabled={isSaving}
                className="primary-button px-8 py-2 min-w-[120px]"
              >
                {isSaving ? (
                  <div className="w-4 h-4 border-2 border-bg border-t-transparent rounded-full animate-spin" />
                ) : (
                  <span className="flex items-center gap-2"><Check size={16} /> Update Privacy</span>
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
