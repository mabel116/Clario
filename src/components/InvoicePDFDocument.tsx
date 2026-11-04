import React from 'react';
import { Document, Page, Text, View, StyleSheet, Font } from '@react-pdf/renderer';
import { InvoiceDetail, ClientDetail } from '../lib/data/types';
import { ProfileRow } from '../lib/sync/schema';
import { formatMoney } from '../lib/money';
import { INTER_REGULAR_B64, INTER_BOLD_B64 } from './fonts';
import { formatDateDisplay } from './ui/DatePickerPopover';

// Register embedded Inter Fonts for network-independent offline PDF generation
Font.register({
  family: 'Inter',
  fonts: [
    { src: INTER_REGULAR_B64, fontWeight: 400 },
    { src: INTER_BOLD_B64, fontWeight: 700 }
  ]
});

const styles = StyleSheet.create({
  page: {
    padding: 40,
    fontSize: 9,
    fontFamily: 'Inter',
    color: '#111827',
    backgroundColor: '#ffffff',
    display: 'flex',
    flexDirection: 'column'
  },
  headerContainer: {
    display: 'flex',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 0,
    marginBottom: 24
  },
  businessDetails: {
    maxWidth: '60%'
  },
  businessName: {
    fontSize: 15,
    fontWeight: 700,
    color: '#111827',
    marginBottom: 4
  },
  businessAddress: {
    fontSize: 9,
    fontWeight: 400,
    color: '#6B7280',
    lineHeight: 1.4
  },
  invoiceMeta: {
    alignItems: 'flex-end',
    textAlign: 'right'
  },
  invoiceTitle: {
    fontSize: 22,
    fontWeight: 700,
    color: '#111827',
    textTransform: 'uppercase',
    letterSpacing: 0.5
  },
  invoiceNumber: {
    fontSize: 9,
    fontWeight: 400,
    color: '#6B7280',
    fontFamily: 'Inter',
    marginTop: 4
  },
  billingContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 24
  },
  billingBlock: {
    width: '48%'
  },
  datesBlock: {
    width: '48%',
    alignItems: 'flex-end',
    textAlign: 'right'
  },
  billedToLabel: {
    fontSize: 8.5,
    fontWeight: 700,
    color: '#6B7280',
    marginBottom: 4
  },
  clientName: {
    fontSize: 11,
    fontWeight: 700,
    color: '#111827',
    marginBottom: 2
  },
  clientCompany: {
    fontSize: 8.5,
    color: '#4B5563',
    lineHeight: 1.4,
    marginBottom: 1
  },
  clientText: {
    fontSize: 8.5,
    color: '#6B7280',
    lineHeight: 1.4
  },
  dateRow: {
    fontSize: 9,
    lineHeight: 1.5,
    marginBottom: 2
  },
  dateLabel: {
    fontSize: 9,
    color: '#6B7280',
    fontWeight: 400
  },
  dateValue: {
    fontSize: 9,
    color: '#111827',
    fontWeight: 700
  },
  // Table layout styles with pagination repeat header support
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    paddingVertical: 8,
    paddingHorizontal: 10,
    alignItems: 'center'
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 0.5,
    borderBottomColor: '#F3F4F6',
    paddingVertical: 10,
    paddingHorizontal: 10,
    alignItems: 'center'
  },
  colDesc: {
    flex: 1,
    paddingRight: 10
  },
  colQty: {
    width: 65,
    textAlign: 'left'
  },
  colPrice: {
    width: 85,
    textAlign: 'right'
  },
  colTotal: {
    width: 85,
    textAlign: 'right'
  },
  headerText: {
    fontSize: 8,
    fontWeight: 700,
    color: '#6B7280'
  },
  cellDescText: {
    fontSize: 8.5,
    fontWeight: 400,
    color: '#1F2937',
    lineHeight: 1.3
  },
  cellTextBold: {
    fontSize: 8.5,
    fontWeight: 700,
    color: '#111827',
    lineHeight: 1.3
  },
  // Totals & Summary section
  summaryContainer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 16,
    marginBottom: 16
  },
  totalsBlock: {
    width: '42%',
    alignItems: 'flex-end'
  },
  totalsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    paddingVertical: 4,
    borderBottomWidth: 0.5,
    borderBottomColor: '#F3F4F6'
  },
  totalsRowPrimary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    paddingVertical: 8
  },
  totalsLabelSecondary: {
    fontSize: 8.5,
    color: '#6B7280',
    fontWeight: 700
  },
  totalsValueSecondary: {
    fontSize: 9,
    fontWeight: 700,
    color: '#374151'
  },
  totalAmountLabel: {
    fontSize: 10.5,
    fontWeight: 700,
    color: '#111827'
  },
  totalAmountValue: {
    fontSize: 14,
    fontWeight: 700,
    color: '#111827'
  },
  paidBadge: {
    marginTop: 8,
    paddingVertical: 4,
    paddingHorizontal: 8,
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    borderRadius: 4,
    alignSelf: 'flex-end'
  },
  paidBadgeText: {
    fontSize: 8,
    fontWeight: 700,
    color: '#059669',
    textTransform: 'uppercase',
    letterSpacing: 0.5
  },
  // Full-width Customer Notes section below totals
  notesSection: {
    width: '100%',
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 14,
    marginTop: 8,
    marginBottom: 24
  },
  notesLabel: {
    fontSize: 8.5,
    fontWeight: 700,
    color: '#4B5563',
    marginBottom: 4
  },
  notesText: {
    fontSize: 8.5,
    color: '#6B7280',
    lineHeight: 1.4
  },
  // Footer and page number styling
  footerContainer: {
    position: 'absolute',
    bottom: 25,
    left: 40,
    right: 40,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  footerText: {
    fontSize: 7,
    color: '#9CA3AF'
  }
});

interface InvoicePDFDocumentProps {
  invoice: InvoiceDetail;
  profile: ProfileRow;
  client: ClientDetail;
}

export function InvoicePDFDocument({ invoice, profile, client }: InvoicePDFDocumentProps) {
  const isSettled = invoice.balanceDueMinor <= 0;
  const formattedIssueDate = invoice.issue_date ? formatDateDisplay(invoice.issue_date) : 'Draft';
  const formattedDueDate = invoice.due_date ? formatDateDisplay(invoice.due_date) : 'On Receipt';

  return (
    <Document title={`Invoice-${invoice.invoice_number}`} author={profile.business_name || 'Clario'}>
      <Page size="A4" style={styles.page}>
        
        {/* Header Block */}
        <View style={styles.headerContainer}>
          <View style={styles.businessDetails}>
            <Text style={styles.businessName}>{profile.business_name || 'Studio'}</Text>
            {profile.business_address ? (
              <Text style={styles.businessAddress}>{profile.business_address}</Text>
            ) : null}
          </View>

          <View style={styles.invoiceMeta}>
            <Text style={styles.invoiceTitle}>INVOICE</Text>
            <Text style={styles.invoiceNumber}>Invoice Number: {invoice.invoice_number}</Text>
          </View>
        </View>

        {/* Metadata Section: Billed To (Left) & Dates (Right) */}
        <View style={styles.billingContainer}>
          <View style={styles.billingBlock}>
            <Text style={styles.billedToLabel}>Billed To:</Text>
            <Text style={styles.clientName}>{client.name}</Text>
            {client.company ? (
              <Text style={styles.clientCompany}>{client.company}</Text>
            ) : null}
            {client.email ? (
              <Text style={styles.clientText}>{client.email}</Text>
            ) : null}
            {client.phone ? (
              <Text style={styles.clientText}>{client.phone}</Text>
            ) : null}
          </View>

          <View style={styles.datesBlock}>
            <Text style={styles.dateRow}>
              <Text style={styles.dateLabel}>Issue Date: </Text>
              <Text style={styles.dateValue}>{formattedIssueDate}</Text>
            </Text>
            <Text style={styles.dateRow}>
              <Text style={styles.dateLabel}>Due Date: </Text>
              <Text style={styles.dateValue}>{formattedDueDate}</Text>
            </Text>
          </View>
        </View>

        {/* Table Header - repeated on new pages */}
        <View style={styles.tableHeader} fixed>
          <View style={styles.colDesc}>
            <Text style={styles.headerText}>Item Description</Text>
          </View>
          <View style={styles.colQty}>
            <Text style={styles.headerText}>Quantity</Text>
          </View>
          <View style={styles.colPrice}>
            <Text style={[styles.headerText, { textAlign: 'right' }]}>Unit Price</Text>
          </View>
          <View style={styles.colTotal}>
            <Text style={[styles.headerText, { textAlign: 'right' }]}>Total</Text>
          </View>
        </View>

        {/* Table Rows */}
        <View>
          {invoice.lineItems && invoice.lineItems.map((item) => (
            <View key={item.id} style={styles.tableRow} wrap={false}>
              <View style={styles.colDesc}>
                <Text style={styles.cellDescText}>{item.description}</Text>
              </View>
              <View style={styles.colQty}>
                <Text style={styles.cellTextBold}>{item.quantity}</Text>
              </View>
              <View style={styles.colPrice}>
                <Text style={[styles.cellTextBold, { textAlign: 'right' }]}>
                  {formatMoney({ amountMinor: item.unit_price_minor, currency: invoice.currency })}
                </Text>
              </View>
              <View style={styles.colTotal}>
                <Text style={[styles.cellTextBold, { textAlign: 'right' }]}>
                  {formatMoney({ amountMinor: item.line_total_minor, currency: invoice.currency })}
                </Text>
              </View>
            </View>
          ))}
        </View>

        {/* Totals Summary Block */}
        <View style={styles.summaryContainer} wrap={false}>
          <View style={styles.totalsBlock}>
            <View style={styles.totalsRowPrimary}>
              <Text style={styles.totalAmountLabel}>Total Amount</Text>
              <Text style={styles.totalAmountValue}>
                {formatMoney({ amountMinor: invoice.total_minor, currency: invoice.currency })}
              </Text>
            </View>

            {invoice.amountPaidMinor > 0 && (
              <View style={styles.totalsRow}>
                <Text style={styles.totalsLabelSecondary}>Paid to Date</Text>
                <Text style={styles.totalsValueSecondary}>
                  {formatMoney({ amountMinor: invoice.amountPaidMinor, currency: invoice.currency })}
                </Text>
              </View>
            )}

            {invoice.amountPaidMinor > 0 && !isSettled && (
              <View style={styles.totalsRow}>
                <Text style={styles.totalsLabelSecondary}>Balance Due</Text>
                <Text style={styles.totalsValueSecondary}>
                  {formatMoney({ amountMinor: invoice.balanceDueMinor, currency: invoice.currency })}
                </Text>
              </View>
            )}

            {/* PAID badge Stamp */}
            {isSettled && (
              <View style={styles.paidBadge}>
                <Text style={styles.paidBadgeText}>Paid</Text>
              </View>
            )}
          </View>
        </View>

        {/* Customer Notes (Only rendered when non-empty) */}
        {invoice.notes && invoice.notes.trim() ? (
          <View style={styles.notesSection} wrap={false}>
            <Text style={styles.notesLabel}>Notes:</Text>
            <Text style={styles.notesText}>{invoice.notes}</Text>
          </View>
        ) : null}

        {/* Footer Page Numbers */}
        <View style={styles.footerContainer} fixed>
          <Text style={styles.footerText}>Thank you for your business.</Text>
          <Text 
            style={styles.footerText} 
            render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} 
          />
        </View>

      </Page>
    </Document>
  );
}
