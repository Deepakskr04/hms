"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  logoutAction,
  changePasswordAction,
  getUsersListAction,
  createStaffUserAction,
  toggleUserActiveAction,
  resetUserPasswordAction,
} from "@/actions/auth-actions";
import type { SessionPayload, UserRole } from "@/lib/session";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  LogOut,
  Shield,
  ShieldAlert,
  KeyRound,
  Users,
  UserPlus,
  Loader2,
  Power,
} from "lucide-react";

interface AccountMenuProps {
  session: SessionPayload | null;
  compact?: boolean;
}

interface StaffUser {
  id: string;
  username: string;
  name: string;
  role: string;
  isActive: boolean;
}

export function AccountMenu({ session, compact = false }: AccountMenuProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"PASSWORD" | "USERS">("PASSWORD");
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  // Change own password
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [isSavingPass, setIsSavingPass] = useState(false);

  // Owner user management
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [newUsername, setNewUsername] = useState("");
  const [newName, setNewName] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [newUserRole, setNewUserRole] = useState<UserRole>("ADMIN");
  const [isCreatingUser, setIsCreatingUser] = useState(false);

  if (!session) return null;

  const isOwner = session.role === "OWNER";

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logoutAction();
      toast.success("Signed out");
      router.push("/login");
      router.refresh();
    } catch {
      toast.error("Failed to sign out");
    } finally {
      setIsLoggingOut(false);
    }
  };

  const loadUsers = async () => {
    if (!isOwner) return;
    setLoadingUsers(true);
    try {
      const res = await getUsersListAction();
      if (res.success) {
        setUsers(res.users);
      }
    } finally {
      setLoadingUsers(false);
    }
  };

  const handleOpenModal = () => {
    setActiveTab("PASSWORD");
    setIsOpen(true);
    if (isOwner) {
      void loadUsers();
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingPass(true);
    try {
      const res = await changePasswordAction({
        currentPassword,
        newPassword,
      });
      if (res.success) {
        toast.success(res.message || "Password updated");
        setCurrentPassword("");
        setNewPassword("");
        setIsOpen(false);
      } else {
        toast.error(res.error || "Could not update password");
      }
    } finally {
      setIsSavingPass(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreatingUser(true);
    try {
      const res = await createStaffUserAction({
        username: newUsername,
        name: newName,
        password: newUserPassword,
        role: newUserRole,
      });
      if (res.success) {
        toast.success(res.message || "Account created");
        setNewUsername("");
        setNewName("");
        setNewUserPassword("");
        await loadUsers();
      } else {
        toast.error(res.error || "Failed to create account");
      }
    } finally {
      setIsCreatingUser(false);
    }
  };

  const handleToggleUser = async (userId: string) => {
    const res = await toggleUserActiveAction(userId);
    if (res.success) {
      toast.success(res.message);
      await loadUsers();
    } else {
      toast.error(res.error || "Failed to update account");
    }
  };

  const handleResetUserPassword = async (user: StaffUser) => {
    const pwd = window.prompt(`Enter new password (min 6 chars) for "${user.username}":`);
    if (!pwd) return;
    const res = await resetUserPasswordAction({ userId: user.id, newPassword: pwd });
    if (res.success) toast.success(res.message);
    else toast.error(res.error || "Failed to reset password");
  };

  return (
    <>
      {compact ? (
        <div className="flex items-center gap-1.5">
          <button
            onClick={handleOpenModal}
            className="flex items-center gap-1.5 bg-muted/60 border rounded-lg px-2 py-1 text-xs hover:bg-accent transition-colors"
          >
            {isOwner ? (
              <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
            ) : (
              <Shield className="h-3.5 w-3.5 text-primary" />
            )}
            <span className="font-bold text-[11px]">{session.role}</span>
          </button>
          <Button
            variant="ghost"
            size="icon"
            onClick={handleLogout}
            disabled={isLoggingOut}
            className="h-7 w-7 text-muted-foreground hover:text-rose-600"
            title="Sign Out"
          >
            <LogOut className="h-3.5 w-3.5" />
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          <button
            onClick={handleOpenModal}
            className="w-full flex items-center justify-between bg-muted/50 hover:bg-accent border rounded-xl p-2.5 text-left transition-colors"
          >
            <div className="flex items-center gap-2 min-w-0">
              <div
                className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 ${
                  isOwner
                    ? "bg-amber-500/15 text-amber-600"
                    : "bg-primary/10 text-primary"
                }`}
              >
                {isOwner ? (
                  <ShieldAlert className="h-4 w-4" />
                ) : (
                  <Shield className="h-4 w-4" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold truncate text-foreground">
                  {session.name}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  @{session.username} • {session.role}
                </p>
              </div>
            </div>
            <KeyRound className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          </button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleLogout}
            disabled={isLoggingOut}
            className="w-full h-8 text-xs text-muted-foreground hover:text-rose-600 hover:border-rose-300 justify-center gap-1.5"
          >
            {isLoggingOut ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <LogOut className="h-3.5 w-3.5" />
            )}
            Sign Out
          </Button>
        </div>
      )}

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto p-5">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold flex items-center gap-2">
              <span>Account & Security</span>
              <Badge variant="outline" className="text-[10px]">
                {session.role}
              </Badge>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Signed in as <strong>{session.name}</strong> (@{session.username})
            </DialogDescription>
          </DialogHeader>

          {isOwner && (
            <div className="flex border-b text-xs font-semibold gap-4">
              <button
                type="button"
                onClick={() => setActiveTab("PASSWORD")}
                className={`pb-2 border-b-2 transition-colors flex items-center gap-1.5 ${
                  activeTab === "PASSWORD"
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground"
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" /> Change Password
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("USERS")}
                className={`pb-2 border-b-2 transition-colors flex items-center gap-1.5 ${
                  activeTab === "USERS"
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground"
                }`}
              >
                <Users className="h-3.5 w-3.5" /> Staff Accounts ({users.length})
              </button>
            </div>
          )}

          {activeTab === "PASSWORD" && (
            <form onSubmit={handleChangePassword} className="space-y-3 pt-1">
              <div className="space-y-1">
                <label className="text-xs font-semibold">Current Password</label>
                <Input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                  className="h-9 text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold">New Password (min 6 chars)</label>
                <Input
                  type="password"
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  className="h-9 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={isSavingPass}>
                  {isSavingPass ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                  ) : null}
                  Update Password
                </Button>
              </div>
            </form>
          )}

          {activeTab === "USERS" && isOwner && (
            <div className="space-y-4 pt-1">
              {/* Existing users */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-muted-foreground uppercase">
                  Registered Accounts
                </span>
                {loadingUsers ? (
                  <div className="py-4 text-center text-xs text-muted-foreground">
                    Loading accounts...
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {users.map((u) => (
                      <div
                        key={u.id}
                        className="border rounded-lg p-2.5 flex items-center justify-between gap-2 text-xs bg-muted/20"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold truncate">{u.name}</span>
                            <Badge variant="outline" className="text-[9px] px-1 py-0">
                              {u.role}
                            </Badge>
                            {!u.isActive && (
                              <Badge variant="destructive" className="text-[9px] px-1 py-0">
                                Disabled
                              </Badge>
                            )}
                          </div>
                          <span className="text-[10px] text-muted-foreground">
                            @{u.username}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => handleResetUserPassword(u)}
                            className="h-7 text-[10px] px-2"
                          >
                            Reset PW
                          </Button>
                          {u.id !== session.userId && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => handleToggleUser(u.id)}
                              className={`h-7 w-7 ${
                                u.isActive ? "text-emerald-600" : "text-rose-600"
                              }`}
                              title={u.isActive ? "Disable account" : "Enable account"}
                            >
                              <Power className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Create new staff user */}
              <form
                onSubmit={handleCreateUser}
                className="border-t pt-3 space-y-2.5"
              >
                <span className="text-xs font-bold flex items-center gap-1.5">
                  <UserPlus className="h-3.5 w-3.5 text-primary" />
                  Add Staff / Owner Account
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    placeholder="Username"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    required
                    className="h-8 text-xs"
                  />
                  <Input
                    placeholder="Full Name"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    required
                    className="h-8 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    type="password"
                    placeholder="Password (min 6)"
                    minLength={6}
                    value={newUserPassword}
                    onChange={(e) => setNewUserPassword(e.target.value)}
                    required
                    className="h-8 text-xs"
                  />
                  <select
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                    className="h-8 text-xs bg-background border rounded px-2"
                  >
                    <option value="ADMIN">ADMIN (Staff)</option>
                    <option value="OWNER">OWNER</option>
                  </select>
                </div>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isCreatingUser}
                  className="w-full h-8 text-xs font-semibold"
                >
                  {isCreatingUser ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                  ) : null}
                  Create Account
                </Button>
              </form>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
