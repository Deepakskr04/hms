"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Room, HotelIssue } from "@prisma/client";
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
import {
  markRoomCleaned,
  markRoomNeedsCleaning,
  markRoomForMaintenance,
} from "@/actions/room-actions";
import { resolveHotelIssue } from "@/actions/finance-and-issues-actions";
import { formatWingName } from "@/lib/room-utils";
import { toast } from "sonner";
import {
  Sparkles,
  Wrench,
  CheckCircle2,
  Loader2,
  AlertTriangle,
  ArrowRight,
} from "lucide-react";

type RoomWithIssues = Room & { issues: HotelIssue[] };

interface RoomStatusModalProps {
  room: RoomWithIssues | null;
  isOpen: boolean;
  onClose: () => void;
  initialMode?: "AUTO" | "MAINTENANCE_CREATE";
}

export function RoomStatusModal({
  room,
  isOpen,
  onClose,
  initialMode = "AUTO",
}: RoomStatusModalProps) {
  const [view, setView] = useState<"STATUS" | "MAINTENANCE_FORM">("STATUS");
  const [issueTitle, setIssueTitle] = useState("");
  const [priority, setPriority] = useState<"NORMAL" | "URGENT">("NORMAL");
  const [isLoading, setIsLoading] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setView(initialMode === "MAINTENANCE_CREATE" ? "MAINTENANCE_FORM" : "STATUS");
      setIssueTitle("");
      setPriority("NORMAL");
    }
  }, [isOpen, initialMode, room?.id]);

  if (!room) return null;

  const openIssues = room.issues?.filter((i) => i.status === "OPEN") || [];

  const handleMarkCleaned = async () => {
    setIsLoading(true);
    try {
      const res = await markRoomCleaned(room.id);
      if (res.success) {
        toast.success(`Room ${room.roomNumber} marked Cleaned & Available.`);
        onClose();
      } else {
        toast.error(res.error || "Failed to update room");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleMarkNeedsCleaning = async () => {
    setIsLoading(true);
    try {
      const res = await markRoomNeedsCleaning(room.id);
      if (res.success) {
        toast.success(`Room ${room.roomNumber} marked Needs Cleaning.`);
        onClose();
      } else {
        toast.error(res.error || "Failed to update room");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmitMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueTitle.trim()) {
      toast.error("Please describe the maintenance issue.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await markRoomForMaintenance({
        roomId: room.id,
        title: issueTitle.trim(),
        priority,
      });
      if (res.success) {
        toast.success(res.message);
        onClose();
      } else {
        toast.error(res.error || "Failed to mark maintenance");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickResolve = async (issueId: string) => {
    setResolvingId(issueId);
    try {
      const res = await resolveHotelIssue({ issueId });
      if (res.success) {
        toast.success(`Issue resolved! Room ${room.roomNumber} updated.`);
        onClose();
      } else {
        toast.error(res.error || "Failed to resolve issue");
      }
    } finally {
      setResolvingId(null);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md p-5 space-y-3">
        <DialogHeader className="space-y-1">
          <div className="flex items-center justify-between">
            <DialogTitle className="text-lg font-bold flex items-center gap-2">
              <span>Room {room.roomNumber}</span>
              <Badge variant="outline" className="text-[11px]">
                {formatWingName(room.wing)}
              </Badge>
            </DialogTitle>
            <Badge
              className={`text-[10px] ${
                room.status === "NEEDS_CLEANING"
                  ? "bg-amber-600 text-white"
                  : room.status === "MAINTENANCE"
                  ? "bg-purple-700 text-white"
                  : room.status === "OCCUPIED"
                  ? "bg-rose-600 text-white"
                  : "bg-emerald-600 text-white"
              }`}
            >
              {room.status.replace(/_/g, " ")}
            </Badge>
          </div>
          <DialogDescription className="text-xs">
            Housekeeping & Maintenance controls synced with the Issues tab.
          </DialogDescription>
        </DialogHeader>

        {view === "STATUS" ? (
          <div className="space-y-3">
            {/* NEEDS_CLEANING Hero Card */}
            {room.status === "NEEDS_CLEANING" && (
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 space-y-3 text-center">
                <div className="h-11 w-11 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
                  <Sparkles className="h-6 w-6" />
                </div>
                <div>
                  <p className="font-bold text-sm text-foreground">
                    Housekeeping Required
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Confirm once Room {room.roomNumber} is cleaned and ready for the next guest.
                  </p>
                </div>
                <Button
                  onClick={handleMarkCleaned}
                  disabled={isLoading}
                  className="w-full h-10 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-2"
                >
                  {isLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  Mark Cleaned & Available
                </Button>
              </div>
            )}

            {/* AVAILABLE Room Manual Status Actions */}
            {room.status === "AVAILABLE" && (
              <div className="space-y-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleMarkNeedsCleaning}
                  disabled={isLoading}
                  className="w-full h-10 justify-start gap-2.5 border-amber-500/40 hover:bg-amber-500/10 text-xs font-semibold"
                >
                  <Sparkles className="h-4 w-4 text-amber-600" />
                  <span>Mark Room as Needs Cleaning</span>
                </Button>
              </div>
            )}

            {/* MAINTENANCE View: Show open issues */}
            {room.status === "MAINTENANCE" && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-purple-700 dark:text-purple-300 flex items-center gap-1.5">
                    <Wrench className="h-3.5 w-3.5" />
                    Active Maintenance Issues ({openIssues.length})
                  </span>
                  <Link
                    href="/issues"
                    className="text-primary hover:underline flex items-center gap-1 text-[11px]"
                  >
                    Issues Tab <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>

                {openIssues.length === 0 ? (
                  <div className="bg-muted/30 border rounded-lg p-3 text-xs text-muted-foreground space-y-2">
                    <p>No open blocking issues found for this room.</p>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={handleMarkCleaned}
                        disabled={isLoading}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                      >
                        Mark Available
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleMarkNeedsCleaning}
                        disabled={isLoading}
                        className="text-xs"
                      >
                        Needs Cleaning
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-52 overflow-y-auto">
                    {openIssues.map((issue) => (
                      <div
                        key={issue.id}
                        className="border rounded-lg p-2.5 bg-purple-500/5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-foreground truncate">
                            {issue.title}
                          </p>
                          <span className="text-[10px] text-muted-foreground">
                            {issue.priority} • {new Date(issue.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <Button
                          size="sm"
                          onClick={() => handleQuickResolve(issue.id)}
                          disabled={resolvingId === issue.id}
                          className="h-7 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                        >
                          {resolvingId === issue.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            "Resolve"
                          )}
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Common Button to Report Maintenance (goes to Issues tab) */}
            <Button
              type="button"
              variant="outline"
              onClick={() => setView("MAINTENANCE_FORM")}
              className="w-full h-10 justify-start gap-2.5 border-purple-500/40 hover:bg-purple-500/10 text-xs font-semibold"
            >
              <Wrench className="h-4 w-4 text-purple-600" />
              <span>
                {room.status === "MAINTENANCE"
                  ? "Log Another Maintenance Issue"
                  : "Flag Maintenance Issue (Goes to Issues Tab)"}
              </span>
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmitMaintenance} className="space-y-3">
            <div className="bg-purple-500/10 border border-purple-500/30 rounded-lg p-2.5 text-xs flex items-start gap-2 text-purple-900 dark:text-purple-200">
              <AlertTriangle className="h-4 w-4 text-purple-600 shrink-0 mt-0.5" />
              <span>
                {room.status === "OCCUPIED"
                  ? "This issue will be logged in the Issues tab. Room stays Occupied until guest checks out, then moves to Maintenance."
                  : `Room ${room.roomNumber} will be marked as Maintenance and this issue will appear in the Issues tab.`}
              </span>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold">Maintenance Issue *</label>
              <Input
                placeholder="e.g. AC water leak, Fan regulator broken, Plumbing"
                value={issueTitle}
                onChange={(e) => setIssueTitle(e.target.value)}
                required
                autoFocus
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold">Priority</label>
              <div className="grid grid-cols-2 gap-2">
                {(["NORMAL", "URGENT"] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    className={`py-1.5 text-xs font-semibold rounded border transition-colors ${
                      priority === p
                        ? p === "URGENT"
                          ? "bg-rose-600 text-white border-rose-600"
                          : "bg-primary text-primary-foreground border-primary"
                        : "bg-background text-muted-foreground hover:bg-accent"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  initialMode === "MAINTENANCE_CREATE" ? onClose() : setView("STATUS")
                }
                disabled={isLoading}
              >
                {initialMode === "MAINTENANCE_CREATE" ? "Cancel" : "Back"}
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isLoading}
                className="bg-purple-700 hover:bg-purple-800 text-white font-semibold"
              >
                {isLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                ) : (
                  <Wrench className="h-3.5 w-3.5 mr-1" />
                )}
                Log & Mark Maintenance
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
