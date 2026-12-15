// components/AccountInfo.tsx
"use client";
import { SectionSkeleton } from "@/components/loading/PageSkeleton";
import { SurfaceCard } from "@/components/shell/PageShell";
import { ImageError, prepareImage } from "@/lib/prepare-image";
import { copyText } from "@/lib/share";
import { dateLocale } from "@/lib/date-locale";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { useEffect, useState, useRef } from "react";
import { Copy, LogOut, X, Loader2, Camera, UserCircle, Calendar, Hash, KeyRound, CheckCircle2, Circle, Eye, EyeOff } from "lucide-react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/lib/supabase";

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

  if (loading) return <SectionSkeleton variant="form" />;
  if (error && !user) return <div className="p-3 text-center text-danger bg-danger/10 rounded-xl m-4 text-sm">{error}</div>;
  if (!user) return null;

  return (
    <SurfaceCard className="space-y-4">
      {successMsg && (
        <div className="bg-success/10 border border-success/30 text-success px-2 py-1.5 rounded-xl flex justify-between items-center text-sm font-medium">
          <span>{successMsg}</span>
          <X className="size-4 cursor-pointer hover:text-success" onClick={() => setSuccessMsg("")} />
        </div>
      )}

        <div className="flex flex-col items-center relative">
          <div className="relative group">
            <div className="size-28 rounded-full p-1 bg-primary shadow-sm">
              <div className="w-full h-full rounded-full overflow-hidden bg-card relative flex items-center justify-center">
                {user.avatar_url ? (
                  <Image src={user.avatar_url} alt={user.full_name || tx("profilePicture")} fill className="object-cover" sizes="112px" loading="eager" fetchPriority="high" />
                ) : (
                  <UserCircle className="size-5 text-foreground" />
                )}
              </div>
            </div>

            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="absolute -bottom-1 -end-1 bg-card text-foreground size-11 grid place-items-center rounded-full shadow-sm border border-border hover:bg-muted transition-colors disabled:opacity-50"
              title={tx("changePicture")}
            >
              {uploading ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
            </button>
            <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" className="hidden" ref={fileInputRef} onChange={handleFileChange} />
          </div>

          <div className="text-center mt-2">
            <h2 className="text-lg font-bold text-foreground">{user.full_name || tx("orthodoxUser")}</h2>
            <p className="text-muted-foreground text-sm font-medium">{user.email}</p>
          </div>
        </div>

        {error && <p className="text-sm text-danger text-center bg-danger/10 p-2 rounded-lg">{error}</p>}

        <div className="bg-muted p-3 rounded-xl space-y-1.5 border border-border text-sm">
          <div className="flex items-center justify-between text-foreground">
            <div className="flex items-center gap-1.5"><Hash className="size-4 text-primary-readable" /> <span className="font-semibold">{tx("accountID")}</span></div>
            <span className="font-mono text-sm text-muted-foreground bg-muted px-2 py-0.5 rounded">{user.id.substring(0, 10)}...</span>
          </div>
          <div className="flex items-center justify-between text-foreground">
            <div className="flex items-center gap-1.5"><Calendar className="size-4 text-primary-readable" /> <span className="font-semibold">{tx("joined")}</span></div>
            <span className="text-sm font-medium text-muted-foreground">{new Date(user.updated_at).toLocaleDateString(dateLocale(locale), { year: 'numeric', month: 'long', day: 'numeric' })}</span>
          </div>
        </div>

        {/* Change Password Collapsible Section / Modal Trigger */}
        <div className="pt-2">
          {showPasswordModal ? (
            <form onSubmit={handleChangePassword} className="bg-muted p-3 rounded-xl border border-border space-y-2">
              <div className="flex items-center justify-between border-b border-border pb-2">
                <span className="text-sm font-bold text-foreground flex items-center gap-1.5">
                  <KeyRound className="size-4 text-primary-readable" />
                  {tx("changePassword")}
                </span>
                <button
                  type="button"
                  onClick={() => setShowPasswordModal(false)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X className="size-5" />
                </button>
              </div>

              {passwordError && (
                <p className="text-sm text-danger bg-danger/10 p-2 rounded-lg border border-danger/30">
                  {passwordError}
                </p>
              )}

              <div className="space-y-2">
                <Label className="text-sm font-semibold text-foreground">{tx("newPassword")}</Label>
                <div className="relative">
                  <Input
                    type={showPasswordText ? "text" : "password"}
                    placeholder="••••••••"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    className="h-12 text-sm pe-11 bg-card border-border"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswordText(!showPasswordText)}
                    className="absolute end-3 top-1/2 transform -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    tabIndex={-1}
                  >
                    {showPasswordText ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                  </button>
                </div>

                {newPassword.length > 0 && (
                  <div className="space-y-2 rounded-xl border border-border bg-card p-3 text-sm">
                    <div className="flex items-center gap-2">
                      {isMinLength ? <CheckCircle2 className="size-5 text-success shrink-0" /> : <Circle className="size-5 text-muted-foreground shrink-0" />}
                      <span className={isMinLength ? "text-success font-medium" : "text-muted-foreground"}>{tx("atLeast6Characters")}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {hasLetter ? <CheckCircle2 className="size-5 text-success shrink-0" /> : <Circle className="size-5 text-muted-foreground shrink-0" />}
                      <span className={hasLetter ? "text-success font-medium" : "text-muted-foreground"}>{tx("containsLetters")}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {hasNumber ? <CheckCircle2 className="size-5 text-success shrink-0" /> : <Circle className="size-5 text-muted-foreground shrink-0" />}
                      <span className={hasNumber ? "text-success font-medium" : "text-muted-foreground"}>{tx("containsNumbers")}</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-4">
                <Label className="text-sm font-semibold text-foreground">{tx("confirmPassword")}</Label>
                <Input
                  type={showPasswordText ? "text" : "password"}
                  placeholder="••••••••"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  className="h-12 text-sm bg-card border-border"
                />
                {confirmPassword.length > 0 && !passwordsMatch && (
                  <p className="text-sm text-danger">{tx("thePasswordsDonTMatchYet")}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowPasswordModal(false)}
                  className="h-12 text-sm rounded-lg"
                >
                  {tx("cancel")}
                </Button>
                <Button
                  type="submit"
                  disabled={updatingPassword || !isPasswordValid || !passwordsMatch}
                  className="h-12 text-sm bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg font-bold"
                >
                  {updatingPassword ? <Loader2 className="size-5 animate-spin" /> : tx("saveChanges")}
                </Button>
              </div>
            </form>
          ) : (
            <Button
              onClick={() => setShowPasswordModal(true)}
              variant="outline"
              className="w-full flex items-center justify-center gap-2 border-border text-foreground hover:bg-muted rounded-xl text-sm font-semibold h-12"
            >
              <KeyRound className="size-5 text-primary-readable" />
              {tx("changePassword")}
            </Button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 pt-4">
          <Button
            onClick={async () => { if (!(await copyText(user.id))) return; setCopied(true); setTimeout(() => setCopied(false), 2000); }}
            variant="outline"
            className="flex gap-2 items-center justify-center border-border text-foreground hover:bg-muted rounded-xl text-sm font-bold h-12"
          >
            {copied ? <span className="text-success">{tx("copied")}</span> : <><Copy className="size-5" /> {tx("copyID")}</>}
          </Button>
          <Button
            onClick={handleLogout}
            variant="destructive"
            className="flex gap-2 items-center justify-center bg-destructive hover:bg-destructive/90 text-destructive-foreground rounded-xl text-sm font-bold h-12"
          >
            <LogOut className="size-5" /> {tx("signOut")}
          </Button>
        </div>
    </SurfaceCard>
  );
}
