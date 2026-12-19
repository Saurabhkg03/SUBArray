"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Plus, Search, Sparkles } from "lucide-react";
import { SERVICE_CATEGORIES, SERVICES_CATALOG } from "@/data/services-catalogue";
import { ServiceLogo } from "@/components/ui/ServiceLogo";
import { SubscriptionForm } from "@/components/subscriptions/SubscriptionForm";
import { iconUrl } from "@/lib/utils";
import type { CatalogService, Subscription } from "@/types/subscription";

interface IconifyResult {
  id: string;
  title: string;
}

export default function NewSubscriptionPage() {
  const router = useRouter();
  const [step, setStep] = useState<"catalogue" | "form">("catalogue");
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [draftInitial, setDraftInitial] = useState<Partial<Subscription> | undefined>(
    undefined
  );

  const [iconQuery, setIconQuery] = useState("");
  const [iconResults, setIconResults] = useState<IconifyResult[]>([]);
  const [loadingIcons, setLoadingIcons] = useState(false);

  const filteredServices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return SERVICES_CATALOG.filter((s) => {
      if (selectedCategory !== "All" && s.category !== selectedCategory) return false;
      if (!q) return true;
      return `${s.name} ${s.category}`.toLowerCase().includes(q);
    });
  }, [search, selectedCategory]);

  // Optional live icon search via Iconify (gracefully skipped offline)
  useEffect(() => {
    const trimmed = iconQuery.trim();
    if (trimmed.length < 2) {
      setIconResults([]);
      return;
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoadingIcons(true);
      try {
        const res = await fetch(
          `https://api.iconify.design/search?query=${encodeURIComponent(trimmed)}&limit=10`,
          { signal: controller.signal }
        );
        const data = await res.json();
        setIconResults(
          (data.icons || []).map((id: string) => ({
            id,
            title: id.split(":")[1]?.replace(/[-_]/g, " ") || id,
          }))
        );
      } catch {
        setIconResults([]);
      } finally {
        setLoadingIcons(false);
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [iconQuery]);

  const chooseService = (svc: CatalogService) => {
    setDraftInitial({
      name: svc.name,
      category: svc.category,
      logo: svc.logo,
      icon: svc.icon,
      domain: svc.domain,
      color: svc.color,
      price: svc.defaultPrice,
      billingCycle: svc.defaultCycle || "monthly",
      planName: svc.defaultPlan,
    });
    setStep("form");
  };

  const chooseCustom = () => {
    setDraftInitial({
      name: search.trim(),
      category: selectedCategory === "All" ? "Other" : selectedCategory,
      logo: search.trim() ? search.trim()[0].toUpperCase() : "S",
      color: "#ffffff",
    });
    setStep("form");
  };

  return (
    <div className="narrow-page">
      <div className="back-head">
        {step === "form" ? (
          <button className="back-btn" onClick={() => setStep("catalogue")}>
            <ArrowLeft size={18} />
            <span>Services</span>
          </button>
        ) : (
          <Link href="/subscriptions" className="back-btn">
            <ArrowLeft size={18} />
            <span>Back</span>
          </Link>
        )}
      </div>

      <div className="page-head">
        <div>
          <span className="page-eyebrow">
            {step === "catalogue" ? "CHOOSE A SERVICE" : "SUBSCRIPTION DETAILS"}
          </span>
          <h1>
            {step === "catalogue"
              ? "Add subscription"
              : draftInitial?.name
              ? `Add ${draftInitial.name}`
              : "Add your own"}
          </h1>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {step === "catalogue" ? (
          <motion.div
            key="catalogue"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            <div className="search-hero-box">
              <Search size={19} />
              <input
                type="search"
                autoFocus
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setIconQuery(e.target.value);
                }}
                placeholder="Search popular services..."
                aria-label="Search services"
              />
            </div>

            <div className="category-chips">
              <button
                className={`cat-chip ${selectedCategory === "All" ? "active" : ""}`}
                onClick={() => setSelectedCategory("All")}
              >
                All
              </button>
              {SERVICE_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  className={`cat-chip ${selectedCategory === cat ? "active" : ""}`}
                  onClick={() => setSelectedCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="catalog-section-head">
              <span>{search ? "Matching services" : "Popular services"}</span>
              <small>{filteredServices.length} bundled locally</small>
            </div>

            <div className="catalog-grid">
              {filteredServices.map((svc) => (
                <button
                  key={svc.name}
                  className="catalog-card"
                  onClick={() => chooseService(svc)}
                >
                  <ServiceLogo
                    name={svc.name}
                    logo={svc.logo}
                    icon={svc.icon}
                    domain={svc.domain}
                    color={svc.color}
                    size="md"
                  />
                  <strong>{svc.name}</strong>
                  <span>{svc.category}</span>
                </button>
              ))}
            </div>

            {iconResults.length > 0 && (
              <div className="iconify-panel">
                <div className="catalog-section-head">
                  <span>
                    <Sparkles size={13} /> Online icon matches
                  </span>
                  <small>{loadingIcons ? "Searching..." : `${iconResults.length} found`}</small>
                </div>
                <div className="iconify-grid">
                  {iconResults.map((res) => (
                    <button
                      key={res.id}
                      onClick={() => {
                        setDraftInitial({
                          name: res.title.replace(/\b\w/g, (l) => l.toUpperCase()),
                          category: "Other",
                          logo: res.title.slice(0, 1).toUpperCase(),
                          icon: res.id,
                          color: "#ffffff",
                        });
                        setStep("form");
                      }}
                    >
                      <img src={iconUrl(res.id)} alt="" />
                      <span>{res.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button className="add-own-card" onClick={chooseCustom}>
              <div className="add-own-icon">
                <Plus size={22} />
              </div>
              <div>
                <strong>Add your own</strong>
                <span>Name, price and logo, your way</span>
              </div>
            </button>
          </motion.div>
        ) : (
          <motion.div
            key="form"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            <SubscriptionForm
              mode="create"
              initial={draftInitial}
              onChangeService={() => setStep("catalogue")}
              onSuccess={(sub) => router.push(`/subscriptions/${sub.id}`)}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
