"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { orderHistory, orderHistoryStore } from "@/features/orders/order-history";
import { usePersistentStore } from "@/hooks/use-persistent-store";

export function ClearHistoryButton() {
  const [saved] = usePersistentStore(orderHistoryStore);

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="outline"
          disabled={saved.length === 0}
          className="h-11 rounded-[10px] border-danger-line bg-danger-bg px-[18px] font-semibold text-destructive hover:bg-danger-bg hover:text-destructive dark:bg-danger-bg"
        >
          Clear history
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Clear transaction history?</AlertDialogTitle>
          <AlertDialogDescription>
            This removes {saved.length} saved order{saved.length === 1 ? "" : "s"} from this device. Orders themselves are not
            cancelled. Note your references first if you may need support.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep history</AlertDialogCancel>
          <AlertDialogAction onClick={orderHistory.clear} className="bg-destructive text-white hover:bg-destructive/90">
            Clear history
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
