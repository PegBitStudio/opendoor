// Pure-DOM SVG Live Data-Flow Map.
// Shows the visitor's on-device profile vault -> Front Door's Guard & Consent gate ->
// independent service origins (plus any blocked unlisted/malicious origins).

import { Catalog } from "./catalog.js";
import { Fields } from "./fields.js";
import { Ledger } from "./ledger.js";
import { Profile } from "./profile.js";

const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl(tag, attrs = {}, text) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

export class Flow {
  /**
   * Compute the pure data-flow state model (also testable in Node without a DOM).
   */
  static computeState() {
    const profile = Profile.all();
    const setIds = Object.keys(profile);
    const basicSet = setIds.filter((id) => !Fields.byId(id)?.private);
    const privateSet = setIds.filter((id) => {
      const f = Fields.byId(id);
      return f?.private && !f?.neverAsked;
    });
    const lockedSet = setIds.filter((id) => Fields.byId(id)?.neverAsked);

    const entries = Ledger.entries();
    const nodes = [];

    for (const svc of Catalog.all()) {
      const matching = entries.filter((e) => {
        const cleanE = String(e.origin || "").replace(/^https?:\/\//, "").replace(/\/+$/, "");
        const cleanS = svc.origin.replace(/^https?:\/\//, "").replace(/\/+$/, "");
        return cleanE === cleanS || e.peer === svc.name;
      });
      const latest = matching.at(-1) || null;
      const allowedFields = svc.fields.filter((id) => Profile.isAllowed(svc.id, id));
      const shareableNow = Object.keys(Profile.shareable(svc.id));
      nodes.push({
        id: svc.id,
        label: svc.name.replace(/^Alder Bay\s+|^Harbor\s+/, ""),
        fullName: svc.name,
        origin: svc.origin,
        color: svc.color || "#1e3a5f",
        custom: Boolean(svc.custom),
        state: latest ? latest.kind : "idle",
        allowedFields,
        shareableNow,
        lastSent: latest?.sent || [],
        lastWithheld: latest?.withheld || [],
        lastNote: latest?.note || (allowedFields.length ? `Ready (${allowedFields.length} allowed)` : "All fields switched off"),
      });
    }

    // Include up to 2 recent blocked external/adversarial origins not in Catalog.all()
    const knownOrigins = new Set(Catalog.all().map((s) => s.origin.replace(/^https?:\/\//, "").replace(/\/+$/, "")));
    const rogueMap = new Map();
    for (const e of entries) {
      if (e.kind !== "blocked") continue;
      const clean = String(e.origin || e.peer || "").replace(/^https?:\/\//, "").replace(/\/+$/, "");
      if (!clean || knownOrigins.has(clean)) continue;
      // Skip if peer name already matched a known service
      if (Catalog.all().some((s) => e.peer.startsWith(s.name))) continue;
      rogueMap.set(clean, e);
    }
    for (const [clean, e] of Array.from(rogueMap.entries()).slice(-2)) {
      nodes.push({
        id: `rogue:${clean}`,
        label: String(e.peer || clean).replace(/\s*\(.*?\)\s*/g, "").slice(0, 22),
        fullName: e.peer || clean,
        origin: e.origin || clean,
        color: "#9f221c",
        custom: false,
        rogue: true,
        state: "blocked",
        allowedFields: [],
        shareableNow: [],
        lastSent: [],
        lastWithheld: e.withheld || [],
        lastNote: e.note || "Blocked before contact",
      });
    }

    return {
      vault: {
        totalSet: setIds.length,
        basicCount: basicSet.length,
        privateCount: privateSet.length,
        lockedCount: lockedSet.length,
      },
      nodes,
    };
  }

  /** Render the interactive SVG data-flow diagram into container + detail box. */
  static render(svgContainer, detailContainer, onSelectNode) {
    if (!svgContainer) return;
    const state = Flow.computeState();
    svgContainer.replaceChildren();

    const rowGap = 50;
    const topPad = 24;
    const count = Math.max(state.nodes.length, 4);
    const height = Math.max(250, topPad * 2 + (count - 1) * rowGap + 44);
    const midY = Math.round(height / 2);

    const svg = svgEl("svg", {
      viewBox: `0 0 580 ${height}`,
      class: "flow-svg",
      role: "img",
      "aria-label": "Live browser data-flow diagram from local device vault through disclosure guard to service sites",
    });

    // Background boundary box showing "Inside Your Browser"
    svg.append(
      svgEl("rect", {
        x: 8,
        y: 8,
        width: 332,
        height: height - 16,
        rx: 14,
        fill: "#f4f7f2",
        stroke: "#c5d6cc",
        "stroke-dasharray": "5 4",
      }),
      svgEl("text", { x: 22, y: 26, class: "flow-zone-label" }, "INSIDE YOUR BROWSER (DEVICE BOUNDARY)"),
      svgEl("text", { x: 368, y: 26, class: "flow-zone-label" }, "EXTERNAL SITES")
    );

    const vaultX = 22;
    const vaultW = 128;
    const vaultH = 116;
    const vaultY = midY - Math.round(vaultH / 2);

    const gateX = 192;
    const gateW = 128;
    const gateH = 92;
    const gateY = midY - Math.round(gateH / 2);

    // Connector from Vault -> Guard Gate
    svg.append(
      svgEl("line", {
        x1: vaultX + vaultW,
        y1: midY,
        x2: gateX,
        y2: midY,
        stroke: "#133a39",
        "stroke-width": 2.2,
      })
    );

    // Paths from Guard Gate -> Each Destination Node
    state.nodes.forEach((node, idx) => {
      const ny = topPad + 22 + idx * rowGap;
      const nx = 366;

      if (node.state === "blocked") {
        // Terminates right at the browser boundary wall (x = 340) with a red X!
        const stopX = 340;
        const d = `M ${gateX + gateW} ${midY} C ${gateX + gateW + 14} ${midY}, ${stopX - 14} ${ny}, ${stopX} ${ny}`;
        svg.append(
          svgEl("path", { d, fill: "none", stroke: "#9f221c", "stroke-width": 2.4, "stroke-dasharray": "4 3" }),
          svgEl("circle", { cx: stopX, cy: ny, r: 8, fill: "#9f221c" }),
          svgEl("text", { x: stopX, y: ny + 3.5, "text-anchor": "middle", fill: "#fff", "font-size": "10", "font-weight": "800" }, "✕")
        );
      } else {
        const stroke = node.state === "sent" ? "#176c57" : node.state === "declined" ? "#8a5b13" : "#b5c3bc";
        const width = node.state === "sent" ? 2.6 : 1.6;
        const dash = node.state === "idle" ? "3 4" : "";
        const d = `M ${gateX + gateW} ${midY} C ${gateX + gateW + 26} ${midY}, ${nx - 26} ${ny}, ${nx} ${ny}`;
        const pathAttrs = { d, fill: "none", stroke, "stroke-width": width };
        if (dash) pathAttrs["stroke-dasharray"] = dash;
        svg.append(svgEl("path", pathAttrs));

        if (node.state === "sent") {
          const mx = Math.round((gateX + gateW + nx) / 2);
          const my = Math.round((midY + ny) / 2) - 4;
          const pillText = `${node.lastSent.length} sent`;
          svg.append(
            svgEl("rect", { x: mx - 20, y: my - 9, width: 40, height: 14, rx: 7, fill: "#176c57" }),
            svgEl("text", { x: mx, y: my + 1.5, "text-anchor": "middle", fill: "#fff", "font-size": "8.5", "font-weight": "700" }, pillText)
          );
        }
      }

      // Destination Peer Pill Node
      const g = svgEl("g", { class: "flow-node-group", tabindex: "0", role: "button", "aria-label": `${node.fullName}: ${node.state}` });
      const bgFill = node.state === "sent" ? "#e9f5ee" : node.state === "blocked" ? "#fdf3f1" : node.state === "declined" ? "#fef9ec" : "#ffffff";
      const borderStroke = node.state === "sent" ? "#176c57" : node.state === "blocked" ? "#9f2d20" : node.color;

      g.append(
        svgEl("rect", {
          x: nx,
          y: ny - 18,
          width: 202,
          height: 36,
          rx: 9,
          fill: bgFill,
          stroke: borderStroke,
          "stroke-width": node.state === "idle" ? 1.3 : 2,
        }),
        svgEl("circle", { cx: nx + 13, cy: ny, r: 4.5, fill: borderStroke }),
        svgEl("text", { x: nx + 24, y: ny - 2, class: "flow-node-title" }, node.label),
        svgEl(
          "text",
          { x: nx + 24, y: ny + 10, class: "flow-node-sub" },
          node.state === "sent"
            ? `SENT (${node.lastSent.length} shared, ${node.lastWithheld.length} kept)`
            : node.state === "blocked"
              ? "BLOCKED AT GUARD"
              : node.state === "declined"
                ? "DECLINED BY YOU"
                : `${node.allowedFields.length} field${node.allowedFields.length === 1 ? "" : "s"} allowed`
        )
      );
      const select = () => {
        if (detailContainer) {
          detailContainer.replaceChildren();
          const title = document.createElement("strong");
          title.textContent = `${node.fullName} (${node.state.toUpperCase()})`;
          const p = document.createElement("p");
          p.textContent = `${node.lastNote} · Origin: ${node.origin}`;
          detailContainer.append(title, p);
        }
        onSelectNode?.(node);
      };
      g.addEventListener("click", select);
      g.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          select();
        }
      });
      svg.append(g);
    });

    // Left Vault Box
    const vaultG = svgEl("g");
    vaultG.append(
      svgEl("rect", { x: vaultX, y: vaultY, width: vaultW, height: vaultH, rx: 11, fill: "#ffffff", stroke: "#133a39", "stroke-width": 1.8 }),
      svgEl("text", { x: vaultX + 12, y: vaultY + 22, class: "flow-box-title" }, "Local Profile"),
      svgEl("text", { x: vaultX + 12, y: vaultY + 42, class: "flow-stat basic" }, `• ${state.vault.basicCount} basic set`),
      svgEl("text", { x: vaultX + 12, y: vaultY + 60, class: "flow-stat priv" }, `• ${state.vault.privateCount} private (off)`),
      svgEl("text", { x: vaultX + 12, y: vaultY + 78, class: "flow-stat lock" }, `• ${state.vault.lockedCount} device-locked`),
      svgEl("text", { x: vaultX + 12, y: vaultY + 100, class: "flow-box-foot" }, "localStorage only")
    );
    svg.append(vaultG);

    // Center Guard & Consent Gate Box
    const gateG = svgEl("g");
    gateG.append(
      svgEl("rect", { x: gateX, y: gateY, width: gateW, height: gateH, rx: 11, fill: "#133a39" }),
      svgEl("text", { x: gateX + 64, y: gateY + 25, "text-anchor": "middle", fill: "#d5ed8f", "font-size": "11", "font-weight": "700" }, "Guard & Consent"),
      svgEl("text", { x: gateX + 64, y: gateY + 44, "text-anchor": "middle", fill: "#d6e6e0", "font-size": "9.5" }, "1. Policy allow-list"),
      svgEl("text", { x: gateX + 64, y: gateY + 59, "text-anchor": "middle", fill: "#d6e6e0", "font-size": "9.5" }, "2. Private-fact scan"),
      svgEl("text", { x: gateX + 64, y: gateY + 74, "text-anchor": "middle", fill: "#d6e6e0", "font-size": "9.5" }, "3. Visitor OK card")
    );
    svg.append(gateG);

    svgContainer.append(svg);
  }
}
