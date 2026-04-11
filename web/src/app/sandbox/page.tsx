"use client";

import { Upload } from "lucide-react";
import { useState } from "react";
import { MediaDragProvider } from "@/components/MediaDragContext";
import {
  AccordionSetting,
  ActionPill,
  ClipListItem,
  DropZonePill,
  GridButton,
  PanelGlass,
  SidebarContainer,
} from "@/components/ui";
import styles from "./page.module.css";

export default function SandboxPage() {
  const [settingsTab, setSettingsTab] = useState<"quality" | "format">(
    "quality",
  );

  return (
    <MediaDragProvider>
    <div className={styles.page}>
      <section
        className={styles.block}
        aria-labelledby="sandbox-typography-heading"
      >
        <h1 id="sandbox-typography-heading" className={styles.h1}>
          Operations Console
        </h1>
        <h2 className={styles.h2}>Galaxon component lab</h2>
        <p className={styles.muted}>
          Token check for typography and glass surfaces. This route has no media
          or pipeline logic.
        </p>
      </section>

      <section className={styles.block} aria-labelledby="sandbox-card-heading">
        <h2 id="sandbox-card-heading" className={styles.h2}>
          Galaxon card
        </h2>
        <PanelGlass className={styles.galaxonCard}>
          <h3 className={styles.cardTitle}>Session overview</h3>
        </PanelGlass>
      </section>

      <section
        className={styles.block}
        aria-labelledby="sandbox-actions-heading"
      >
        <h2 id="sandbox-actions-heading" className={styles.h2}>
          Actions
        </h2>
        <div className={styles.actionRow}>
          <button
            type="button"
            className={styles.iconFab}
            aria-label="Upload"
          >
            <Upload size={20} strokeWidth={2} aria-hidden />
          </button>
          <button type="button" className={styles.btnPrimary}>
            Generate
          </button>
        </div>
      </section>

      <section
        className={styles.block}
        aria-labelledby="sandbox-primitives-heading"
      >
        <h2 id="sandbox-primitives-heading" className={styles.h2}>
          Layout primitives
        </h2>
        <div className={styles.primitivesStack}>
          <SidebarContainer className={styles.sidebarDemo}>
            <ClipListItem filename="practice_cut_01.mp4" />
            <ClipListItem filename="game_segment_wide_take.mp4" />
          </SidebarContainer>
          <div className={styles.aspectRow}>
            <GridButton label="16:9" />
            <GridButton label="9:16" active />
          </div>
          <div className={styles.accordionSingle}>
            <AccordionSetting label="Output settings" />
          </div>
          <DropZonePill className={styles.dropDemo} />
          <ActionPill ready className={styles.sandboxActionPill} />
        </div>
      </section>

      <section className={styles.block} aria-labelledby="sandbox-pill-heading">
        <h2 id="sandbox-pill-heading" className={styles.h2}>
          Settings pill
        </h2>
        <div
          className={styles.settingsPill}
          role="tablist"
          aria-label="Output settings"
        >
          <button
            type="button"
            role="tab"
            aria-selected={settingsTab === "quality"}
            className={
              settingsTab === "quality"
                ? styles.pillOptActive
                : styles.pillOpt
            }
            onClick={() => setSettingsTab("quality")}
          >
            Quality
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={settingsTab === "format"}
            className={
              settingsTab === "format"
                ? styles.pillOptActive
                : styles.pillOpt
            }
            onClick={() => setSettingsTab("format")}
          >
            Format
          </button>
        </div>
      </section>
    </div>
    </MediaDragProvider>
  );
}
