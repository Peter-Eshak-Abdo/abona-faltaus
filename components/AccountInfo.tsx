// components/AccountInfo.tsx
"use client";
import { ImageError, prepareImage } from "@/lib/prepare-image";
import { copyText } from "@/lib/share";
import { dateLocale } from "@/lib/date-locale";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { useEffect, useState, useRef } from "react";
import { Copy, LogOut, X, Loader2, Camera, UserCircle, Calendar, Hash, ArrowRight, KeyRound, CheckCircle2, Circle, Eye, EyeOff } from "lucide-react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/supabase";
import BackButton from "@/components/navigation/BackButton";

interface UserProfile {
  id: string;
  full_name: string;
  avatar_url: string | null;
  email: string;
  updated_at: string;
}

export default function AccountInfo() {
  const tx = useTranslations("Account");
  const locale = useLocale();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // In-app password change states
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswordText, setShowPasswordText] = useState(false);
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const isMinLength = newPassword.length >= 6;
  const hasLetter = /[a-zA-Z\u0621-\u064A]/.test(newPassword);
  const hasNumber = /[0-9]/.test(newPassword);
  const isPasswordValid = isMinLength && hasLetter && hasNumber;
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;

  useEffect(() => {
    const checkUser = async () => {
      const { data: { user }, error } = await supabase.auth.getUser();
      if (!user || error) {
        router.push("/auth/signin");
      }
    };
    const timeout = setTimeout(checkUser, 500);
    return () => clearTimeout(timeout);
  }, [router]);

  useEffect(() => {
    const getProfile = async () => {
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !session) {
        setError(tx("noSession"));
        setLoading(false);
        router.push('/auth/signin');
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('id, full_name, avatar_url, updated_at')
        .eq('id', session.user.id)
        .maybeSingle();

      if (profileError) {
        setError(tx("somethingWentWrongPleaseTryAgain"));
      } else {
        // A brand-new account may not have a profiles row yet: fall back to auth metadata.
        setUser({
          id: profile?.id ?? session.user.id,
          full_name: profile?.full_name ?? session.user.user_metadata?.full_name ?? '',
          avatar_url: profile?.avatar_url ?? session.user.user_metadata?.avatar_url ?? null,
          email: session.user.email || '',
          updated_at: profile?.updated_at ?? ''
        });
      }
      setLoading(false);
    };

    getProfile();
  }, [router, tx]);

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!event.target.files || event.target.files.length === 0 || !user) return;

    const file = event.target.files[0];
    const filePath = `${user.id}-${crypto.randomUUID()}.jpg`;

    setUploading(true);
    setError(null);

    try {
      const photo = await prepareImage(file);
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, photo, { cacheControl: '3600', upsert: true, contentType: "image/jpeg" });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(filePath);

      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: publicUrl })
        .eq('id', user.id);

      if (updateError) throw updateError;

      setUser((prevUser) => prevUser ? { ...prevUser, avatar_url: publicUrl } : null);
      setSuccessMsg(tx("profilePictureUpdated"));
      setTimeout(() => setSuccessMsg(""), 3000);
    } catch (err) {
      if (!(err instanceof ImageError)) console.error("avatar upload failed", err);
      setError(err instanceof ImageError ? tx(`image.${err.problem}`) : tx("theUploadFailed"));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);

    if (!isPasswordValid) {
      setPasswordError(tx("pleaseMeetAllThePasswordRequirements"));
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError(tx("thePasswordsDonTMatch"));
      return;
    }

    setUpdatingPassword(true);

    try {
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateError) {
        setPasswordError(updateError.message || tx("thePasswordCouldNotBeChanged"));
      } else {
        setSuccessMsg(tx("passwordChanged"));
        setShowPasswordModal(false);
        setNewPassword("");
        setConfirmPassword("");
        setTimeout(() => setSuccessMsg(""), 4000);
      }
    } catch {
      setPasswordError(tx("somethingWentWrongPleaseTryAgain"));
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/auth/signin");
  };

  if (loading) return <div className="flex justify-center items-center h-28"><Loader2 className="w-8 h-8 text-amber-700 animate-spin" /></div>;
  if (error && !user) return <div className="p-3 text-center text-red-600 bg-red-50 rounded-xl m-4 text-xs">{error}</div>;
  if (!user) return null;

  return (
    <Card className="w-full max-w-sm mx-auto shadow-md rounded-2xl border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-stone-100 dark:border-zinc-800">
        <BackButton
          fallbackUrl="/"
          className="flex items-center gap-2 text-xs font-semibold text-stone-600 hover:text-stone-900 dark:text-zinc-400 dark:hover:text-zinc-100 transition-colors p-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-zinc-800"
          title={tx("back")}
        >
          <ArrowRight className="ltr:rotate-180 w-4 h-4" />
          <span>{tx("back")}</span>
        </BackButton>
        <span className="text-xs font-bold text-stone-400">{tx("profile")}</span>
      </div>

      {successMsg && (
        <div className="mx-2 mt-2 bg-green-50 border border-green-200 text-green-700 px-2 py-1.5 rounded-xl flex justify-between items-center text-xs font-medium">
          <span>{successMsg}</span>
          <X className="w-4 h-4 cursor-pointer hover:text-green-900" onClick={() => setSuccessMsg("")} />
        </div>
      )}

      <CardContent className="p-3 space-y-2">
        <div className="flex flex-col items-center relative">
          <div className="relative group">
            <div className="w-20 h-20 rounded-full p-1 bg-linear-to-tr from-amber-700 to-amber-400 shadow-sm">
              <div className="w-full h-full rounded-full overflow-hidden bg-white relative flex items-center justify-center">
                {user.avatar_url ? (
                  <Image src={user.avatar_url} alt={user.full_name || tx("profilePicture")} fill className="object-cover" sizes="80px" loading="eager" fetchPriority="high" />
                ) : (
                  <UserCircle className="w-16 h-16 text-stone-300" />
                )}
              </div>
            </div>

            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="absolute bottom-0 right-0 bg-stone-900 text-white p-1.5 rounded-full shadow border-2 border-white hover:bg-stone-800 transition-colors disabled:opacity-50"
              title={tx("changePicture")}
            >
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
            </button>
            <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" className="hidden" ref={fileInputRef} onChange={handleFileChange} />
          </div>

          <div className="text-center mt-2">
            <h2 className="text-lg font-bold text-stone-900 dark:text-zinc-100">{user.full_name || tx("orthodoxUser")}</h2>
            <p className="text-stone-500 dark:text-zinc-400 text-xs font-medium">{user.email}</p>
          </div>
        </div>

        {error && <p className="text-xs text-red-600 text-center bg-red-50 p-2 rounded-lg">{error}</p>}

        <div className="bg-stone-50 dark:bg-zinc-800/50 p-3 rounded-xl space-y-1.5 border border-stone-100 dark:border-zinc-800 text-xs">
          <div className="flex items-center justify-between text-stone-700 dark:text-zinc-300">
            <div className="flex items-center gap-1.5"><Hash className="w-3.5 h-3.5 text-amber-700" /> <span className="font-semibold">{tx("accountID")}</span></div>
            <span className="font-mono text-[11px] text-stone-500 dark:text-zinc-400 bg-stone-200/70 dark:bg-zinc-700 px-2 py-0.5 rounded">{user.id.substring(0, 10)}...</span>
          </div>
          <div className="flex items-center justify-between text-stone-700 dark:text-zinc-300">
            <div className="flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5 text-amber-700" /> <span className="font-semibold">{tx("joined")}</span></div>
            <span className="text-[11px] font-medium text-stone-600 dark:text-zinc-400">{new Date(user.updated_at).toLocaleDateString(dateLocale(locale), { year: 'numeric', month: 'long', day: 'numeric' })}</span>
          </div>
        </div>

        {/* Change Password Collapsible Section / Modal Trigger */}
        <div className="pt-2">
          {showPasswordModal ? (
            <form onSubmit={handleChangePassword} className="bg-stone-50 dark:bg-zinc-800/60 p-3 rounded-xl border border-stone-200 dark:border-zinc-700 space-y-2">
              <div className="flex items-center justify-between border-b border-stone-200/60 dark:border-zinc-700 pb-2">
                <span className="text-xs font-bold text-stone-800 dark:text-zinc-200 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-amber-700" />
                  {tx("changePassword")}
                </span>
                <button
                  type="button"
                  onClick={() => setShowPasswordModal(false)}
                  className="text-stone-400 hover:text-stone-600 dark:hover:text-zinc-200"
                >
                  <X className="w-14 h-14" />
                </button>
              </div>

              {passwordError && (
                <p className="text-[11px] text-red-600 bg-red-50 dark:bg-red-950/40 p-2 rounded-lg border border-red-200">
                  {passwordError}
                </p>
              )}

              <div className="space-y-2">
                <Label className="text-[11px] font-semibold text-stone-700 dark:text-zinc-300">{tx("newPassword")}</Label>
                <div className="relative">
                  <Input
                    type={showPasswordText ? "text" : "password"}
                    placeholder="••••••••"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    className="h-12 text-xs ps-4 pe-8 bg-white dark:bg-zinc-900 border-stone-200 dark:border-zinc-700"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswordText(!showPasswordText)}
                    className="absolute left-4 top-1/2 transform -translate-y-1/2 text-stone-400 hover:text-stone-600"
                    tabIndex={-1}
                  >
                    {showPasswordText ? <EyeOff className="w-14 h-14" /> : <Eye className="w-14 h-14" />}
                  </button>
                </div>

                {newPassword.length > 0 && (
                  <div className="bg-white/80 dark:bg-zinc-900/80 p-6 rounded-lg border border-stone-200 dark:border-zinc-700 space-y-4 text-[10px]">
                    <div className="flex items-center gap-4">
                      {isMinLength ? <CheckCircle2 className="w-12 h-12 text-green-600 shrink-0" /> : <Circle className="w-12 h-12 text-stone-400 shrink-0" />}
                      <span className={isMinLength ? "text-green-700 font-medium" : "text-stone-500"}>{tx("atLeast6Characters")}</span>
                    </div>
                    <div className="flex items-center gap-4">
                      {hasLetter ? <CheckCircle2 className="w-12 h-12 text-green-600 shrink-0" /> : <Circle className="w-12 h-12 text-stone-400 shrink-0" />}
                      <span className={hasLetter ? "text-green-700 font-medium" : "text-stone-500"}>{tx("containsLetters")}</span>
                    </div>
                    <div className="flex items-center gap-4">
                      {hasNumber ? <CheckCircle2 className="w-12 h-12 text-green-600 shrink-0" /> : <Circle className="w-12 h-12 text-stone-400 shrink-0" />}
                      <span className={hasNumber ? "text-green-700 font-medium" : "text-stone-500"}>{tx("containsNumbers")}</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-4">
                <Label className="text-[11px] font-semibold text-stone-700 dark:text-zinc-300">{tx("confirmPassword")}</Label>
                <Input
                  type={showPasswordText ? "text" : "password"}
                  placeholder="••••••••"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  className="h-12 text-xs bg-white dark:bg-zinc-900 border-stone-200 dark:border-zinc-700"
                />
                {confirmPassword.length > 0 && !passwordsMatch && (
                  <p className="text-[10px] text-red-500">{tx("thePasswordsDonTMatchYet")}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowPasswordModal(false)}
                  className="h-12 text-xs rounded-lg"
                >
                  {tx("cancel")}
                </Button>
                <Button
                  type="submit"
                  disabled={updatingPassword || !isPasswordValid || !passwordsMatch}
                  className="h-12 text-xs bg-amber-700 hover:bg-amber-800 text-white rounded-lg font-bold"
                >
                  {updatingPassword ? <Loader2 className="w-14 h-14 animate-spin" /> : tx("saveChanges")}
                </Button>
              </div>
            </form>
          ) : (
            <Button
              onClick={() => setShowPasswordModal(true)}
              variant="outline"
              className="w-full flex items-center justify-center gap-2 border-stone-200 dark:border-zinc-700 text-stone-700 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800 rounded-xl text-xs font-semibold h-12"
            >
              <KeyRound className="w-14 h-14 text-amber-700" />
              {tx("changePassword")}
            </Button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-4">
          <Button
            onClick={async () => { if (!(await copyText(user.id))) return; setCopied(true); setTimeout(() => setCopied(false), 2000); }}
            variant="outline"
            className="flex gap-4 items-center justify-center border-stone-200 dark:border-zinc-700 text-stone-700 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800 rounded-xl text-xs font-bold h-12"
          >
            {copied ? <span className="text-green-600">{tx("copied")}</span> : <><Copy className="w-14 h-14" /> {tx("copyID")}</>}
          </Button>
          <Button
            onClick={handleLogout}
            variant="destructive"
            className="flex gap-4 items-center justify-center bg-red-700 hover:bg-red-800 text-white rounded-xl text-xs font-bold h-12"
          >
            <LogOut className="w-14 h-14" /> {tx("signOut")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
