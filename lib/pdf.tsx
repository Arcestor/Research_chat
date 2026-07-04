import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer
} from "@react-pdf/renderer";
import type { ReactElement } from "react";
import type { CompetitorInfo, ReportPayload, ReportPdfProps } from "./types";

const styles = StyleSheet.create({
  page: {
    padding: 36,
    fontSize: 10,
    fontFamily: "Helvetica",
    color: "#111827",
    lineHeight: 1.4
  },
  title: {
    fontSize: 22,
    fontWeight: 700,
    marginBottom: 6
  },
  subtitle: {
    fontSize: 10,
    color: "#4b5563",
    marginBottom: 20
  },
  section: {
    marginBottom: 18
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: 700,
    marginBottom: 8,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: "#d1d5db",
    borderBottomStyle: "solid"
  },
  label: {
    fontWeight: 700
  },
  paragraph: {
    marginBottom: 6
  },
  listItem: {
    marginBottom: 4
  },
  table: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderStyle: "solid"
  },
  tableRow: {
    flexDirection: "row"
  },
  tableHeader: {
    backgroundColor: "#f3f4f6",
    fontWeight: 700
  },
  tableCellName: {
    width: "24%",
    padding: 6,
    borderRightWidth: 1,
    borderRightColor: "#d1d5db",
    borderRightStyle: "solid",
    borderBottomWidth: 1,
    borderBottomColor: "#d1d5db",
    borderBottomStyle: "solid"
  },
  tableCellWebsite: {
    width: "28%",
    padding: 6,
    borderRightWidth: 1,
    borderRightColor: "#d1d5db",
    borderRightStyle: "solid",
    borderBottomWidth: 1,
    borderBottomColor: "#d1d5db",
    borderBottomStyle: "solid"
  },
  tableCellSummary: {
    width: "48%",
    padding: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#d1d5db",
    borderBottomStyle: "solid"
  },
  muted: {
    color: "#6b7280"
  }
});

function deriveDisplayName(query: string): string {
  const trimmed = query.trim();
  try {
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(normalized);
    const hostname = url.hostname.replace(/^www\./, "");
    if (hostname.includes(".")) {
      const name = hostname.split(".")[0];
      return name.charAt(0).toUpperCase() + name.slice(1);
    }
  } catch {
    // Not a valid URL, use as-is
  }
  return trimmed;
}

export function ReportDocument({ payload }: ReportPdfProps): ReactElement {
  const analysis = payload.analysis;

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <Text style={styles.title}>{deriveDisplayName(payload.query)} Research Report</Text>
        <Text style={styles.subtitle}>
          Generated from {payload.website ?? "unresolved website"}
          {payload.model ? ` using ${payload.model}` : ""}
        </Text>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Company Info</Text>
          <Text style={styles.paragraph}>
            <Text style={styles.label}>Website: </Text>
            {payload.website ?? "Not found"}
          </Text>
          <Text style={styles.paragraph}>
            <Text style={styles.label}>Summary: </Text>
            {analysis?.summary ?? "No summary available."}
          </Text>
          <Text style={styles.paragraph}>
            <Text style={styles.label}>Phone: </Text>
            {analysis?.phone ?? "Not found"}
          </Text>
          <Text style={styles.paragraph}>
            <Text style={styles.label}>Address: </Text>
            {analysis?.address ?? "Not found"}
          </Text>
        </View>

        <ListSection
          title="Products/Services"
          emptyText="No products or services found."
          items={analysis?.productsServices ?? []}
        />

        <ListSection
          title="Pain Points"
          emptyText="No pain points found."
          items={analysis?.painPoints ?? []}
        />

        <CompetitorsTable competitors={payload.competitors} />

        {payload.errors.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Partial Failure Notes</Text>
            {payload.errors.map((error) => (
              <Text key={`${error.stage}-${error.message}`} style={styles.listItem}>
                - {error.stage}: {error.message}
              </Text>
            ))}
          </View>
        ) : null}
      </Page>
    </Document>
  );
}

export function ReportPdf(props: ReportPdfProps): ReactElement {
  return <ReportDocument {...props} />;
}

export async function renderReportPdf(payload: ReportPayload): Promise<Buffer> {
  return renderToBuffer(<ReportDocument payload={payload} />);
}

function ListSection({
  title,
  items,
  emptyText
}: {
  title: string;
  items: string[];
  emptyText: string;
}): ReactElement {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {items.length > 0 ? (
        items.map((item) => (
          <Text key={item} style={styles.listItem}>
            - {item}
          </Text>
        ))
      ) : (
        <Text style={styles.muted}>{emptyText}</Text>
      )}
    </View>
  );
}

function CompetitorsTable({ competitors }: { competitors: CompetitorInfo[] }): ReactElement {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Competitors</Text>
      <View style={styles.table}>
        <View style={[styles.tableRow, styles.tableHeader]}>
          <Text style={styles.tableCellName}>Name</Text>
          <Text style={styles.tableCellWebsite}>Website</Text>
          <Text style={styles.tableCellSummary}>Summary</Text>
        </View>
        {competitors.length > 0 ? (
          competitors.map((competitor) => (
            <View key={`${competitor.name}-${competitor.website ?? ""}`} style={styles.tableRow}>
              <Text style={styles.tableCellName}>{competitor.name}</Text>
              <Text style={styles.tableCellWebsite}>{competitor.website ?? "Not found"}</Text>
              <Text style={styles.tableCellSummary}>
                {competitor.summary ?? competitor.sourceUrl ?? "No summary available."}
              </Text>
            </View>
          ))
        ) : (
          <View style={styles.tableRow}>
            <Text style={styles.tableCellName}>None</Text>
            <Text style={styles.tableCellWebsite}>-</Text>
            <Text style={styles.tableCellSummary}>No competitors found.</Text>
          </View>
        )}
      </View>
    </View>
  );
}
