"use client";

import { use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { SubscriptionForm } from "@/components/subscriptions/SubscriptionForm";

export default function EditSubscriptionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const { subscriptions, loadingSubscriptions } = useApp();

  const sub = subscriptions.find((s) => s.id === id);

  if (loadingSubscriptions) {
    return (
      <div className="narrow-page">
        <div className="detail-skeleton skeleton" />
      </div>
    );
  }

  if (!sub) {
    return (
      <div className="narrow-page empty-state">
        <h2>Subscription not found</h2>
        <Link href="/subscriptions" className="btn btn-primary">
          Back to subscriptions
        </Link>
      </div>
    );
  }

  return (
    <div className="narrow-page">
      <div className="back-head">
        <Link href={`/subscriptions/${sub.id}`} className="back-btn">
          <ArrowLeft size={18} />
          <span>Back to {sub.name}</span>
        </Link>
      </div>

      <div className="page-head">
        <div>
          <span className="page-eyebrow">EDIT</span>
          <h1>{sub.name}</h1>
        </div>
      </div>

      <SubscriptionForm
        mode="edit"
        initial={sub}
        onSuccess={() => router.push(`/subscriptions/${sub.id}`)}
      />
    </div>
  );
}
