"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  Download,
  Loader2,
  MessageSquareText,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";

import { api } from "@/components/app/api-client";
import { SignatureButton } from "@/components/app/design-system";
import { useToast } from "@/hooks/use-toast";
import type { BusinessSettingsDTO, FaqDTO } from "@/lib/whatsapp/types";
import { cn } from "@/lib/utils";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

const BOT_TONES = ["Friendly", "Professional", "Concise"] as const;
const MAX_KEYWORD_BADGES = 3;

interface ParsedFaqItem {
  question: string;
  answer: string;
  keywords: string;
  isActive: boolean;
}

function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

/* Postel's law (principle 18): be liberal in what we accept. Keywords may be
   separated by commas, semicolons, pipes or new lines - normalize quietly. */
function normalizeKeywords(raw: string): string {
  return raw
    .split(/[,;|\n]+/)
    .map((k) => k.trim())
    .filter(Boolean)
    .join(", ");
}

function readFileText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Failed to read the selected file."));
    reader.readAsText(file);
  });
}

/** Parses pasted/JSON file content into normalized FAQ items. Supports [...] or { faqs: [...] }. */
function extractJsonFaqs(text: string): { items: ParsedFaqItem[]; total: number } | null {
  try {
    const parsed: unknown = JSON.parse(text);
    let raw: unknown;
    if (Array.isArray(parsed)) {
      raw = parsed;
    } else if (
      parsed &&
      typeof parsed === "object" &&
      Array.isArray((parsed as { faqs?: unknown }).faqs)
    ) {
      raw = (parsed as { faqs: unknown[] }).faqs;
    } else {
      return null;
    }
    const list = raw as unknown[];
    const items = list
      .map((entry): ParsedFaqItem | null => {
        if (!entry || typeof entry !== "object") return null;
        const rec = entry as Record<string, unknown>;
        const question = typeof rec.question === "string" ? rec.question.trim() : "";
        const answer = typeof rec.answer === "string" ? rec.answer.trim() : "";
        if (!question || !answer) return null;
        let keywords = "";
        if (typeof rec.keywords === "string") keywords = rec.keywords;
        else if (Array.isArray(rec.keywords)) {
          keywords = rec.keywords
            .filter((k): k is string => typeof k === "string")
            .join(", ");
        }
        const isActive = typeof rec.isActive === "boolean" ? rec.isActive : true;
        return { question, answer, keywords, isActive };
      })
      .filter((item): item is ParsedFaqItem => item !== null);
    return { items, total: list.length };
  } catch {
    return null;
  }
}

export function FaqView({ onChanged }: { onChanged?: () => void }) {
  const { toast } = useToast();

  // Business Context Profile
  const [settings, setSettings] = useState<BusinessSettingsDTO | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [profileOpen, setProfileOpen] = useState(true);
  const [businessName, setBusinessName] = useState("");
  const [businessAddress, setBusinessAddress] = useState("");
  const [businessInfo, setBusinessInfo] = useState("");
  const [botTone, setBotTone] = useState<string>("Friendly");
  const [savingProfile, setSavingProfile] = useState(false);

  // FAQ list
  const [faqs, setFaqs] = useState<FaqDTO[]>([]);
  const [loadingFaqs, setLoadingFaqs] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const searchDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Add / Edit dialog
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorMode, setEditorMode] = useState<"add" | "edit">("add");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formQuestion, setFormQuestion] = useState("");
  const [formAnswer, setFormAnswer] = useState("");
  const [formKeywords, setFormKeywords] = useState("");
  const [formActive, setFormActive] = useState(true);
  const [savingFaq, setSavingFaq] = useState(false);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<FaqDTO | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Exaggerated feedback (principle 10): bump to replay the error shake
  const [formInvalidTick, setFormInvalidTick] = useState(0);

  /* Items 7 + 8 - validate on blur & error states: a field only becomes
     "touched" when it loses focus (or a submit is attempted). Inline error
     messages render for touched fields only, so the user is never scolded
     mid-typing; each error is wired with aria-invalid + aria-describedby. */
  const [touchedQuestion, setTouchedQuestion] = useState(false);
  const [touchedAnswer, setTouchedAnswer] = useState(false);
  const [submittedOnce, setSubmittedOnce] = useState(false);

  // Import dialog
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importPaste, setImportPaste] = useState("");
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadFaqs = useCallback(
    async (search: string = "") => {
      setLoadingFaqs(true);
      try {
        const res = await api.getFaqs(search);
        setFaqs(res.faqs);
      } catch (err) {
        toast({
          title: "Could not load FAQs",
          description: errorMessage(err, "Please try again in a moment."),
          variant: "destructive",
        });
      } finally {
        setLoadingFaqs(false);
      }
    },
    [toast]
  );

  const loadSettings = useCallback(async () => {
    setSettingsLoading(true);
    try {
      const res = await api.getSettings();
      setSettings(res.settings);
    } catch (err) {
      toast({
        title: "Could not load business profile",
        description: errorMessage(err, "Please try again in a moment."),
        variant: "destructive",
      });
    } finally {
      setSettingsLoading(false);
    }
  }, [toast]);

  // Initial loads - defer so the effect body never sets state synchronously.
  useEffect(() => {
    queueMicrotask(() => void loadSettings());
  }, []);

  // Debounced search (also performs the initial load with an empty query)
  useEffect(() => {
    if (searchDebounce.current) clearTimeout(searchDebounce.current);
    searchDebounce.current = setTimeout(() => {
      void loadFaqs(searchQuery);
    }, 300);
    return () => {
      if (searchDebounce.current) clearTimeout(searchDebounce.current);
    };
  }, [searchQuery, loadFaqs]);

  // Sync profile fields once settings arrive.
  useEffect(() => {
    if (!settings) return;
    queueMicrotask(() => {
      setBusinessName(settings.businessName);
      setBusinessAddress(settings.businessAddress);
      setBusinessInfo(settings.businessInfo);
      setBotTone(settings.botTone || "Friendly");
    });
  }, [settings]);

  const toneChoices = useMemo(() => {
    if (BOT_TONES.includes(botTone as (typeof BOT_TONES)[number])) {
      return [...BOT_TONES];
    }
    return [botTone, ...BOT_TONES].filter(Boolean);
  }, [botTone]);

  async function handleSaveProfile() {
    setSavingProfile(true);
    try {
      const res = await api.updateSettings({
        businessName: businessName.trim(),
        businessAddress: businessAddress.trim(),
        businessInfo: businessInfo.trim(),
        botTone,
      });
      setSettings(res.settings);
      toast({
        title: "Business profile saved",
        description: "The AI will use these details when answering customers.",
      });
      onChanged?.();
    } catch (err) {
      toast({
        title: "Could not save business profile",
        description: errorMessage(err, "Please try again in a moment."),
        variant: "destructive",
      });
    } finally {
      setSavingProfile(false);
    }
  }

  function openAddDialog() {
    setEditorMode("add");
    setEditingId(null);
    setFormQuestion("");
    setFormAnswer("");
    setFormKeywords("");
    setFormActive(true);
    setTouchedQuestion(false);
    setTouchedAnswer(false);
    setSubmittedOnce(false);
    setEditorOpen(true);
  }

  function openEditDialog(faq: FaqDTO) {
    setEditorMode("edit");
    setEditingId(faq.id);
    setFormQuestion(faq.question);
    setFormAnswer(faq.answer);
    setFormKeywords(faq.keywords);
    setFormActive(faq.isActive);
    setTouchedQuestion(false);
    setTouchedAnswer(false);
    setSubmittedOnce(false);
    setEditorOpen(true);
  }

  async function handleSaveFaq() {
    setSubmittedOnce(true); // a submit attempt counts as a blur for every field
    if (!formQuestion.trim() || !formAnswer.trim()) {
      setTouchedQuestion(true);
      setTouchedAnswer(true);
      setFormInvalidTick((t) => t + 1); // shake the form - exaggerated feedback
      toast({
        title: "Question and answer are required",
        description: "Fill in both fields before saving the FAQ.",
        variant: "destructive",
      });
      return;
    }
    setSavingFaq(true);
    try {
      const payload = {
        question: formQuestion.trim(),
        answer: formAnswer.trim(),
        keywords: normalizeKeywords(formKeywords),
        isActive: formActive,
      };
      if (editorMode === "add") {
        await api.createFaq(payload);
        toast({
          title: "FAQ created",
          description: "The AI can use this answer right away.",
        });
        setEditorOpen(false);
        onChanged?.();
        if (searchQuery) {
          setSearchQuery("");
        } else {
          await loadFaqs();
        }
      } else if (editingId) {
        await api.updateFaq(editingId, payload);
        toast({ title: "FAQ updated", description: "Your changes are now live for the AI." });
        setEditorOpen(false);
        onChanged?.();
        await loadFaqs(searchQuery);
      }
    } catch (err) {
      toast({
        title: editorMode === "add" ? "Could not create FAQ" : "Could not update FAQ",
        description: errorMessage(err, "Please try again in a moment."),
        variant: "destructive",
      });
    } finally {
      setSavingFaq(false);
    }
  }

  async function handleToggleActive(faq: FaqDTO, checked: boolean) {
    // Optimistic update
    setFaqs((prev) =>
      prev.map((f) => (f.id === faq.id ? { ...f, isActive: checked } : f))
    );
    try {
      await api.updateFaq(faq.id, { isActive: checked });
      onChanged?.();
    } catch (err) {
      // Roll back on failure
      setFaqs((prev) =>
        prev.map((f) => (f.id === faq.id ? { ...f, isActive: !checked } : f))
      );
      toast({
        title: "Could not update FAQ",
        description: errorMessage(err, "Please try again in a moment."),
        variant: "destructive",
      });
    }
  }

  async function handleDeleteFaq() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteFaq(deleteTarget.id);
      toast({ title: "FAQ deleted", description: "The question-answer pair was removed." });
      setDeleteTarget(null);
      onChanged?.();
      await loadFaqs(searchQuery);
    } catch (err) {
      toast({
        title: "Could not delete FAQ",
        description: errorMessage(err, "Please try again in a moment."),
        variant: "destructive",
      });
    } finally {
      setDeleting(false);
    }
  }

  async function runImport(text: string, isJson: boolean) {
    if (isJson) {
      const parsed = extractJsonFaqs(text);
      if (!parsed) {
        toast({
          title: "Could not parse JSON",
          description: 'Expected an array of FAQs or an object like { "faqs": [...] } with question and answer fields.',
          variant: "destructive",
        });
        return;
      }
      if (parsed.items.length === 0) {
        toast({
          title: "Nothing to import",
          description: `Found ${parsed.total} entries but none had both a question and an answer.`,
          variant: "destructive",
        });
        return;
      }
      const res = await api.importFaqs({ items: parsed.items });
      toast({
        title: `Imported ${res.imported} FAQs (${res.skipped} skipped)`,
        description: "Your FAQ library has been updated.",
      });
    } else {
      const res = await api.importFaqs({ csv: text });
      toast({
        title: `Imported ${res.imported} FAQs (${res.skipped} skipped)`,
        description: "Your FAQ library has been updated.",
      });
    }
    setImportOpen(false);
    setImportPaste("");
    setImportFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    onChanged?.();
    await loadFaqs(searchQuery);
  }

  async function handleImportSubmit() {
    const pasted = importPaste.trim();
    if (!importFile && !pasted) {
      toast({
        title: "Nothing to import",
        description: "Choose a .csv or .json file, or paste your FAQ data below.",
        variant: "destructive",
      });
      return;
    }
    setImporting(true);
    try {
      if (importFile) {
        const text = await readFileText(importFile);
        const trimmed = text.trim();
        const lowerName = importFile.name.toLowerCase();
        const isJson =
          lowerName.endsWith(".json") || trimmed.startsWith("{") || trimmed.startsWith("[");
        await runImport(text, isJson);
      } else {
        const isJson = pasted.startsWith("{") || pasted.startsWith("[");
        await runImport(pasted, isJson);
      }
    } catch (err) {
      toast({
        title: "Import failed",
        description: errorMessage(err, "Please check the file format and try again."),
        variant: "destructive",
      });
    } finally {
      setImporting(false);
    }
  }

  const keywordList = (faq: FaqDTO): string[] =>
    faq.keywords
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean);

  const activeCount = faqs.filter((f) => f.isActive).length;

  /* Items 7 + 8 - computed error state, rendered only for touched fields. */
  const questionError = formQuestion.trim() ? null : "A question is required.";
  const answerError = formAnswer.trim() ? null : "An answer is required.";
  const showQuestionError = Boolean((touchedQuestion || submittedOnce) && questionError);
  const showAnswerError = Boolean((touchedAnswer || submittedOnce) && answerError);

  return (
    <div className="animate-fade-up space-y-6">
      {/* Section A - Business profile */}
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
          <div className="space-y-1.5">
            <CardTitle className="text-base font-semibold text-ink">Business profile</CardTitle>
            <CardDescription className="text-ink-soft">
              Used in the AI system prompt so answers reflect your business.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9 rounded-lg"
            onClick={() => setProfileOpen((v) => !v)}
            aria-expanded={profileOpen}
            aria-controls="business-profile-content"
            aria-label={profileOpen ? "Collapse business profile" : "Expand business profile"}
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-200 ${
                profileOpen ? "rotate-180" : ""
              }`}
            />
          </Button>
        </CardHeader>
        {profileOpen && (
          <CardContent
            id="business-profile-content"
            className="animate-fade-in space-y-4"
          >
            {settingsLoading ? (
              <div className="animate-fade-in space-y-4">
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-9 w-48" />
              </div>
            ) : (
              /* Item 5 - enter to submit: pressing Enter in any single-line
                 field submits the form natively; no onClick button handler. */
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSaveProfile();
                }}
              >
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="business-name" className="text-xs font-medium text-ink-muted">Business Name</Label>
                    <Input
                      id="business-name"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="e.g. Dhaka Fresh Grocers"
                      className="w-full border-ink/10 bg-white"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="business-address" className="text-xs font-medium text-ink-muted">Address</Label>
                    <Input
                      id="business-address"
                      value={businessAddress}
                      onChange={(e) => setBusinessAddress(e.target.value)}
                      placeholder="e.g. 12 Gulshan Ave, Dhaka 1212"
                      className="w-full border-ink/10 bg-white"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="business-info" className="text-xs font-medium text-ink-muted">Payment / Delivery / Service Policy</Label>
                  <Textarea
                    id="business-info"
                    rows={3}
                    value={businessInfo}
                    onChange={(e) => setBusinessInfo(e.target.value)}
                    placeholder="e.g. Cash on delivery and bKash accepted. Free delivery inside Dhaka on orders over 2000 BDT. Returns accepted within 7 days."
                    className="w-full border-ink/10 bg-white"
                  />
                  <p className="text-xs text-ink-muted">
                    Opening hours, delivery areas, refund rules - anything the AI should quote
                    verbatim.
                  </p>
                </div>
                <div className="space-y-2 md:w-1/2">
                  <Label htmlFor="bot-tone" className="text-xs font-medium text-ink-muted">Bot Tone</Label>
                  <Select value={botTone} onValueChange={setBotTone}>
                    <SelectTrigger id="bot-tone" className="w-full border-ink/10 bg-white">
                      <SelectValue placeholder="Select a tone" />
                    </SelectTrigger>
                    <SelectContent>
                      {toneChoices.map((tone) => (
                        <SelectItem key={tone} value={tone}>
                          {tone}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex justify-end pt-2">
                  {/* Item 1 - disable on submit: the button locks + shows a
                      spinner for the entire save round-trip. */}
                  <Button
                    type="submit"
                    className="min-h-11 px-5"
                    disabled={savingProfile}
                  >
                    {savingProfile && <Loader2 className="h-4 w-4 animate-spin" />}
                    Save Profile
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        )}
      </Card>

      {/* Section B - FAQ library */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold text-ink">FAQ library</CardTitle>
          <CardDescription className="text-ink-soft">
            Question-answer pairs the AI matches against customer messages. {faqs.length > 0 && (
              <span className="font-medium tabular-nums text-ink">
                {faqs.length} total, {activeCount} active.
              </span>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Toolbar */}
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="relative w-full md:max-w-sm">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <Input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search questions, answers, keywords..."
                aria-label="Search FAQs"
                className="h-11 rounded-lg border-ink/10 bg-white pl-11"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <SignatureButton
                variant="lime"
                icon={<Plus className="h-4 w-4" />}
                onClick={openAddDialog}
                ariaLabel="Add FAQ"
              >
                Add FAQ
              </SignatureButton>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-11 px-4"
                onClick={() => setImportOpen(true)}
              >
                <Upload className="h-4 w-4" />
                Import
              </Button>
              {/* Hick's law (principle 15): one Export decision instead of two
                  competing buttons - the format choice happens inside. */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="min-h-11 px-4">
                    <Download className="h-4 w-4" />
                    Export
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem asChild>
                    <a href="/api/faqs/export?format=csv" download className="cursor-pointer">
                      <Download className="h-4 w-4" />
                      Export CSV
                    </a>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <a href="/api/faqs/export?format=json" download className="cursor-pointer">
                      <Download className="h-4 w-4" />
                      Export JSON
                    </a>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {/* Table */}
          <div className="max-h-[480px] animate-fade-in overflow-y-auto custom-scrollbar rounded-lg border border-ink/10 bg-white [&_td]:px-4 [&_td]:py-3.5 [&_th]:px-4 [&_th]:py-3">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-white/95 backdrop-blur-sm">
                <TableRow>
                  <TableHead className="w-[32%] text-xs font-medium text-ink-muted">Question</TableHead>
                  <TableHead className="hidden md:table-cell text-xs font-medium text-ink-muted">Answer</TableHead>
                  <TableHead className="hidden sm:table-cell text-xs font-medium text-ink-muted">Keywords</TableHead>
                  <TableHead className="text-xs font-medium text-ink-muted">Active</TableHead>
                  <TableHead className="text-right text-xs font-medium text-ink-muted">Actions</TableHead>
                </TableRow>
              </TableHeader>
              {/* Rows cascade in 30ms apart (motion rule 3) */}
              <TableBody className="stagger-rows">
                {loadingFaqs ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <TableRow key={`faq-skeleton-${i}`}>
                      <TableCell>
                        <Skeleton className="h-4 w-full max-w-[240px]" />
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        <Skeleton className="h-4 w-full max-w-[200px]" />
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        <Skeleton className="h-4 w-24" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="h-5 w-9" />
                      </TableCell>
                      <TableCell>
                        <Skeleton className="ml-auto h-5 w-16" />
                      </TableCell>
                    </TableRow>
                  ))
                ) : faqs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5}>
                      <div className="flex animate-fade-up flex-col items-center justify-center gap-2 py-12 text-center">
                        <MessageSquareText className="h-6 w-6 text-ink-muted" />
                        <p className="text-sm font-medium text-ink">
                          {searchQuery
                            ? "No FAQs match your search"
                            : "No FAQs yet - add your first question-answer pair"}
                        </p>
                        <p className="text-xs text-ink-muted">
                          {searchQuery
                            ? "Try a different keyword or clear the search."
                            : "These answers power the AI auto-replies."}
                        </p>
                        {!searchQuery && (
                          <Button size="sm" className="mt-2 min-h-11 px-4" onClick={openAddDialog}>
                            <Plus className="h-4 w-4" />
                            Add FAQ
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  faqs.map((faq) => {
                    const keywords = keywordList(faq);
                    const shown = keywords.slice(0, MAX_KEYWORD_BADGES);
                    const extra = keywords.length - shown.length;
                    return (
                      <TableRow
                        key={faq.id}
                        className={
                          faq.isActive
                            ? "transition-colors hover:bg-lime-soft/40"
                            : "opacity-70 transition-colors hover:bg-lime-soft/40"
                        }
                      >
                        <TableCell className="max-w-[280px] md:max-w-[320px]">
                          <span className="block truncate font-semibold text-ink" title={faq.question}>
                            {faq.question}
                          </span>
                        </TableCell>
                        <TableCell className="hidden max-w-[260px] whitespace-normal md:table-cell">
                          <span className="block line-clamp-2 text-ink-soft" title={faq.answer}>
                            {faq.answer}
                          </span>
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">
                          <div className="flex max-w-[220px] flex-wrap gap-1">
                            {shown.map((k) => (
                              <Badge
                                key={k}
                                variant="outline"
                                className="max-w-[110px] truncate rounded-md border-lime/50 bg-lime-soft/60 px-2 py-0.5 text-[10px] font-medium text-olive-deep transition-colors"
                              >
                                {k}
                              </Badge>
                            ))}
                            {extra > 0 && (
                              <Badge
                                variant="outline"
                                className="rounded-md border-ink/10 bg-cream px-2 py-0.5 text-[10px] font-medium text-ink-muted transition-colors"
                              >
                                +{extra}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Switch
                            checked={faq.isActive}
                            onCheckedChange={(v) => handleToggleActive(faq, v)}
                            aria-label={faq.isActive ? "Deactivate FAQ" : "Activate FAQ"}
                          />
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-11 w-11 rounded-lg"
                              onClick={() => openEditDialog(faq)}
                              aria-label={`Edit FAQ: ${faq.question}`}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-11 w-11 rounded-lg text-destructive hover:text-destructive"
                              onClick={() => setDeleteTarget(faq)}
                              aria-label={`Delete FAQ: ${faq.question}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Add / Edit dialog */}
      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editorMode === "add" ? "Add FAQ" : "Edit FAQ"}</DialogTitle>
            <DialogDescription>
              The AI matches customer messages against the question and keywords to send this
              answer.
            </DialogDescription>
          </DialogHeader>
          {/* Item 5 - enter to submit: the whole editor is a real <form>, so
              pressing Enter in the question or keywords field submits natively. */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSaveFaq();
            }}
            className="grid gap-4"
          >
          <div
            key={formInvalidTick}
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label htmlFor="faq-question" className="text-xs font-medium text-ink-muted">Question</Label>
              <Input
                id="faq-question"
                value={formQuestion}
                onChange={(e) => setFormQuestion(e.target.value)}
                /* Item 7 - validate on blur: the error appears when the user
                   leaves the field, not while they are still typing. */
                onBlur={() => setTouchedQuestion(true)}
                aria-invalid={showQuestionError || undefined}
                aria-describedby={showQuestionError ? "faq-question-error" : undefined}
                placeholder="e.g. Do you deliver outside Dhaka?"
                className={cn(
                  "w-full bg-white",
                  showQuestionError
                    ? "border-destructive focus-visible:ring-destructive/20"
                    : "border-ink/10"
                )}
              />
              {/* Item 8 - error state: inline, specific, and announced to
                  screen readers via role="alert" + aria-describedby. */}
              {showQuestionError && (
                <p id="faq-question-error" role="alert" className="text-xs font-semibold text-destructive">
                  {questionError}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="faq-answer" className="text-xs font-medium text-ink-muted">Answer</Label>
              <Textarea
                id="faq-answer"
                rows={4}
                value={formAnswer}
                onChange={(e) => setFormAnswer(e.target.value)}
                onBlur={() => setTouchedAnswer(true)}
                aria-invalid={showAnswerError || undefined}
                aria-describedby={showAnswerError ? "faq-answer-error" : undefined}
                placeholder="e.g. Yes, we deliver nationwide via courier. Delivery takes 2-4 days and costs 150 BDT."
                className={cn(
                  "w-full bg-white",
                  showAnswerError
                    ? "border-destructive focus-visible:ring-destructive/20"
                    : "border-ink/10"
                )}
              />
              {showAnswerError && (
                <p id="faq-answer-error" role="alert" className="text-xs font-semibold text-destructive">
                  {answerError}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="faq-keywords" className="text-xs font-medium text-ink-muted">Keywords</Label>
              <Input
                id="faq-keywords"
                value={formKeywords}
                onChange={(e) => setFormKeywords(e.target.value)}
                placeholder="price, delivery, shipping"
                className="w-full border-ink/10 bg-white"
              />
              {/* Postel's law (principle 18): commas, semicolons, pipes or new
                  lines all work - we normalize on save. */}
              <p className="text-xs text-ink-muted">
                Separated by commas, semicolons or new lines - used for faster matching.
              </p>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-ink/10 bg-cream-light p-3 transition-colors">
              <div className="space-y-0.5">
                <Label htmlFor="faq-active" className="text-xs font-medium text-ink-muted">
                  Active
                </Label>
                <p className="text-xs text-ink-muted">
                  Only active FAQs are used in AI replies.
                </p>
              </div>
              <Switch
                id="faq-active"
                checked={formActive}
                onCheckedChange={setFormActive}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditorOpen(false)}
              disabled={savingFaq}
            >
              Cancel
            </Button>
            {/* Item 1 - disable on submit: locked with a spinner for the whole
                round-trip so a double click can never create two FAQs. */}
            <Button
              type="submit"
              className="min-h-11 px-5"
              disabled={savingFaq}
            >
              {savingFaq && <Loader2 className="h-4 w-4 animate-spin" />}
              {editorMode === "add" ? "Create FAQ" : "Save Changes"}
            </Button>
          </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this FAQ?</AlertDialogTitle>
            <AlertDialogDescription>
              This FAQ will be permanently removed. The AI will no longer be able to use it to
              answer customer questions.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleDeleteFaq();
              }}
              disabled={deleting}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Import dialog */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Import FAQs</DialogTitle>
            <DialogDescription>
              Upload a .csv or .json file, or paste the data below. JSON supports an array of
              FAQs or an object with a &quot;faqs&quot; array; CSV needs question and answer
              columns.
            </DialogDescription>
          </DialogHeader>
          {/* Item 5 - enter to submit works here too (paste field included). */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleImportSubmit();
            }}
            className="grid gap-4"
          >
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="faq-import-file" className="text-xs font-medium text-ink-muted">File</Label>
              <Input
                ref={fileInputRef}
                id="faq-import-file"
                type="file"
                accept=".csv,.json"
                onChange={(e) => setImportFile(e.target.files?.[0] ?? null)}
                className="w-full cursor-pointer border-ink/10 bg-white"
              />
            </div>
            <div className="flex items-center gap-3">
              <div className="h-px flex-1 bg-ink/10" />
              <span className="text-xs text-ink-muted">or paste data</span>
              <div className="h-px flex-1 bg-ink/10" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="faq-import-paste" className="text-xs font-medium text-ink-muted">Paste JSON or CSV</Label>
              <Textarea
                id="faq-import-paste"
                rows={5}
                value={importPaste}
                onChange={(e) => setImportPaste(e.target.value)}
                placeholder='[{"question": "Do you deliver?", "answer": "Yes, nationwide.", "keywords": "delivery"}]'
                className="w-full border-ink/10 bg-white font-mono text-xs"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setImportOpen(false)}
              disabled={importing}
            >
              Cancel
            </Button>
            {/* Item 1 - disable on submit for the whole import round-trip. */}
            <Button
              type="submit"
              className="min-h-11 px-5"
              disabled={importing}
            >
              {importing && <Loader2 className="h-4 w-4 animate-spin" />}
              Import
            </Button>
          </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
