import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { answerLinkQuestion, type LinkQuestion } from "@/lib/data";

/** Asks "is this the same product?" one at a time and remembers each answer. */
export function LinkQuestions({ questions, onDone }: { questions: LinkQuestion[]; onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const q = questions[index];
  if (!q) return null;

  async function answer(same: boolean) {
    if (!q) return;
    setBusy(true);
    try {
      await answerLinkQuestion(q, same);
      if (index + 1 >= questions.length) onDone();
      else setIndex(index + 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save your answer");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onDone()}>
      <DialogContent className="rounded-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl">Same product?</DialogTitle>
          <DialogDescription>
            Question {index + 1} of {questions.length}. Your answer is remembered.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 text-base">
          <p className="rounded-xl bg-muted p-3">
            <span className="block text-sm text-muted-foreground">New item</span>
            {q.description}
          </p>
          <p className="rounded-xl bg-muted p-3">
            <span className="block text-sm text-muted-foreground">Existing product card</span>
            {q.productName}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Button variant="outline" size="xl" disabled={busy} onClick={() => answer(false)}>
            Different
          </Button>
          <Button size="xl" disabled={busy} onClick={() => answer(true)}>
            Same product
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
