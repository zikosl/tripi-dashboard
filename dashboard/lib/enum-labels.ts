const labels: Record<string, [string, string]> = {
  DRAFT: ['مسودة', 'Draft'], PUBLISHED: ['منشورة', 'Published'], FULL: ['مكتملة العدد', 'Full'], IN_PROGRESS: ['جارية', 'In progress'], COMPLETED: ['مكتملة', 'Completed'], CANCELLED: ['ملغاة', 'Canceled'], ARCHIVED: ['مؤرشفة', 'Archived'],
  PENDING: ['قيد الانتظار', 'Pending'], APPROVED: ['معتمد', 'Approved'], SUSPENDED: ['معلّق', 'Suspended'], REJECTED: ['مرفوض', 'Rejected'],
  PENDING_APPROVAL: ['بانتظار الموافقة', 'Pending approval'], PENDING_PAYMENT: ['بانتظار الدفع', 'Pending payment'], PAYMENT_REVIEW: ['مراجعة الدفع', 'Payment review'], CONFIRMED: ['مؤكد', 'Confirmed'], CANCELLED_BY_CUSTOMER: ['ألغاه العميل', 'Canceled by customer'], CANCELLED_BY_ORGANIZER: ['ألغاه المنظم', 'Canceled by organizer'], EXPIRED: ['منتهي المهلة', 'Expired'],
  UNPAID: ['غير مدفوع', 'Unpaid'], PENDING_VERIFICATION: ['بانتظار التحقق', 'Pending verification'], PAID: ['مدفوع', 'Paid'], REFUND_PENDING: ['بانتظار الاسترداد', 'Refund pending'], REFUNDED: ['مسترد', 'Refunded'],
  ACTIVE: ['نشط', 'Active'], INACTIVE: ['غير نشط', 'Inactive'], DISABLED: ['معطّل', 'Disabled'], INVITED: ['مدعو', 'Invited'],
  OPEN: ['مفتوحة', 'Open'], IN_REVIEW: ['قيد المراجعة', 'In review'], RESOLVED: ['محلولة', 'Resolved'],
  CASH: ['نقدًا', 'Cash'], BANK_TRANSFER: ['تحويل بنكي', 'Bank transfer'], PAYMENT_PROOF: ['إثبات دفع', 'Payment proof'], ONLINE: ['دفع إلكتروني', 'Online'],
  SUPER_ADMIN: ['مدير عام', 'Super admin'], ORGANIZER_ADMIN: ['مدير المنظم', 'Organizer admin'], ORGANIZER_STAFF: ['موظف المنظم', 'Organizer staff'], CUSTOMER: ['عميل', 'Customer'],
  ADULT: ['بالغ', 'Adult'], CHILD: ['طفل', 'Child'], INFANT: ['رضيع', 'Infant'],
  Active: ['نشط', 'Active'], Inactive: ['غير نشط', 'Inactive'], Custom: ['مخصص', 'Custom'],
  ELIGIBLE: ['جاهز للتسوية', 'Ready to settle'], PARTIALLY_SETTLED: ['مسوّى جزئيًا', 'Partially settled'], SETTLED: ['مسوّى', 'Settled'], REVERSED: ['معكوس', 'Reversed'], DISPUTED: ['محل نزاع', 'Disputed'],
  AGENCY_OWES_TRIPI: ['مستحق لتريبي', 'Agency owes Tripi'], TRIPI_OWES_AGENCY: ['مستحق للوكالة', 'Tripi owes agency'],
  PARTIALLY_PAID: ['مدفوع جزئيًا', 'Partially paid'],
};

export function enumLabel(value: unknown, ar: boolean) {
  const key = String(value ?? '');
  return labels[key]?.[ar ? 0 : 1] ?? key.replaceAll('_', ' ').toLowerCase().replace(/^./, (letter) => letter.toUpperCase());
}
