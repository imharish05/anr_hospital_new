'use strict';

const SHIPPING_FEE = 99;

const POLICY_DEFAULTS = {
  policy_shipping: {
    title: 'Shipping & Delivery Policy',
    effectiveLine: 'Effective Date: January 1, 2026 • ANR Hospital Garments Bangalore Hub',
    content: `<h2>Dispatch Origin &amp; Facility</h2>
<p>All medical apparel products ordered through our platform are manufactured, sterilized, packed, and dispatched directly from our central manufacturing facility located at <strong>Banashankari, Bengaluru, Karnataka 560070, India</strong>.</p>

<h2>Processing &amp; Dispatch Timelines</h2>
<ul>
  <li><strong>Non-Customized Plain Apparel (24 to 48 Hours):</strong> Standard scrub suits, lab coats, and patient wear in stock are dispatched within 1–2 business days.</li>
  <li><strong>Custom Embroidery Garments (3 to 5 Business Days):</strong> Requires computerized Tajima machine digitization, custom stitching (doctor name or hospital crest), and sterile QA before dispatch.</li>
</ul>

<h2>Domestic Courier Partners &amp; Tracking</h2>
<p>We partner with India's leading surface and air cargo providers including <strong>Blue Dart Express</strong>, <strong>DTDC</strong>, and <strong>Delhivery</strong>. Once your consignment is booked, an automated SMS and WhatsApp update containing your courier airway bill (AWB) number and live tracking link will be provided.</p>

<h2>Shipping Charges</h2>
<ul>
  <li><strong>Retail &amp; Clinic Orders:</strong> Standard Pan-India delivery carries a flat ₹${SHIPPING_FEE} shipping charge per order, shown clearly in your cart before you pay.</li>
  <li><strong>Institutional Freight:</strong> Bulk orders above 100 units enjoy direct factory road logistics coordination arranged by our dispatch managers.</li>
</ul>

<h2>Undelivered or Returned Shipments</h2>
<p>If a parcel cannot be delivered due to incorrect delivery address or recipient unavailability after 3 delivery attempts, the package will return to our Bangalore facility. Reshipment will be arranged upon confirmation of revised clinical contact details.</p>`,
  },

  policy_refund: {
    title: 'Cancellation & Refund Policy',
    effectiveLine: 'Strict Hospital Sanitary Compliance • Non-Returnable Healthcare Apparel',
    content: `<h2>Hospital Sanitary Exclusion: No Returns &amp; No Exchanges</h2>
<p>In strict adherence to medical safety, clinical infection control, and biomedical sterilization guidelines, all medical apparel products (scrub suits, doctor lab coats, patient wear, and OT linens) are <strong>non-returnable and non-exchangeable</strong> once dispatched and delivered. We do not restock or resell apparel that has left our sterile Bangalore fulfillment center.</p>

<h2>Order Cancellation (Pre-Shipment Only)</h2>
<p>Customers and healthcare institutions may cancel an order strictly before the consignment has been dispatched or handed over to our logistics partners:</p>
<ul>
  <li><strong>Plain / Off-the-Shelf Apparel:</strong> Cancellations are eligible anytime prior to the order status transitioning to <em>SHIPPED</em> in the customer tracking portal.</li>
  <li><strong>Personalized Embroidery Orders:</strong> Once computerized Tajima embroidery digitization and custom name tag stitching has commenced on a garment, that specific garment becomes non-cancellable.</li>
</ul>

<h2>How to Request a Pre-Shipment Cancellation</h2>
<ul>
  <li><strong>Customer Portal:</strong> Navigate to My Account → Orders and click <em>Request Cancellation</em>.</li>
  <li><strong>Direct Telephone Desk:</strong> Call our dispatch coordinators with your Order ID.</li>
  <li><strong>Customer Support Form:</strong> Submit your Order ID via the Contact Us page.</li>
</ul>

<h2>Refund Calculation &amp; Settlement Timeline</h2>
<ul>
  <li><strong>Prepaid (Razorpay / UPI / Cards) — 5 to 7 Business Days:</strong> 100% of the eligible order amount is credited back to the original source account per standard RBI payment gateway settlement norms.</li>
  <li><strong>Cash on Delivery (COD) — Zero Outstanding Dues:</strong> Because no advance transaction was collected, the order is simply marked as cancelled in the system with zero balance owed.</li>
</ul>

<h2>Transit Damage &amp; Manufacturing Defect Guarantee</h2>
<p>While returns and exchanges are excluded, ANR Hospital Garments maintains a 100% factory guarantee against transit damage or stitching flaws. If an item arrives damaged or with incorrect customization from our side, please notify us <strong>within 48 hours of delivery</strong> with unboxing photos or videos at <a href="mailto:contact@anrhospitalgarments.com">contact@anrhospitalgarments.com</a>. Upon verification, a fresh replacement garment will be produced and dispatched express at zero additional cost.</p>`,
  },

  policy_terms: {
    title: 'Terms & Conditions',
    effectiveLine: 'Last Updated: January 1, 2026 • ANR Hospital Garments Bangalore',
    content: `<h2>Acceptance of Terms</h2>
<p>By accessing, browsing, or purchasing medical apparel from ANR Hospital Garments through our digital platform or institutional sales desks, you agree to be bound by these Terms and Conditions and all associated policies including our Cancellation &amp; Refund Policy.</p>

<h2>Medical Uniform Specifications &amp; Customization</h2>
<p>Our garments are engineered for healthcare personnel. When uploading hospital crest logos or doctor names for computerized embroidery, the customer warrants that they possess lawful authorization to use said trademarks and names. ANR Hospital Garments disclaims liability for unauthorized crest reproductions supplied by purchasers.</p>

<h2>Pricing, Commercial Invoicing &amp; Taxes</h2>
<p>All retail consumer prices listed are in Indian National Rupees (INR) and include applicable Goods and Services Tax (GST). For institutional hospital orders, official GST commercial tax invoices indicating HSN/SAC codes and eligible Input Tax Credit (ITC) will be issued upon provision of a verified 15-digit GSTIN.</p>

<h2>Sanitary Exclusion of Returns</h2>
<p>In compliance with medical sanitary regulations, all hospital garments are non-returnable and non-exchangeable once dispatched from our Bangalore manufacturing facility. Cancellations are permitted strictly prior to courier dispatch.</p>

<h2>Governing Law &amp; Jurisdiction</h2>
<p>These terms shall be governed by and construed in accordance with the laws of the Republic of India. Any disputes arising out of or in connection with transactions on this platform shall be subject to the exclusive jurisdiction of the competent courts in Bangalore, Karnataka.</p>`,
  },

  policy_privacy: {
    title: 'Privacy Policy',
    effectiveLine: 'ANR Hospital Garments • Healthcare Confidentiality Standards',
    content: `<h2>Information We Collect</h2>
<p>We collect information necessary to process your healthcare apparel orders, customize doctor name embroidery, deliver to clinical facilities, and issue commercial GST tax invoices:</p>
<ul>
  <li><strong>Identity Information:</strong> Doctor / Purchaser Name, Hospital / Clinic Name, Designation.</li>
  <li><strong>Contact Details:</strong> Phone number, email address, clinical shipping and billing addresses.</li>
  <li><strong>Tax Information:</strong> Hospital Legal Entity Name and 15-digit GSTIN (where provided).</li>
  <li><strong>Customization Content:</strong> Doctor embroidery names, department lines, and uploaded hospital crest vector files.</li>
</ul>

<h2>How We Use Your Data</h2>
<p>Your information is used solely for order production, precision embroidery, freight logistics coordination, GST invoice generation, and customer service communication. <strong>We strictly do not sell, rent, or trade healthcare professional contact details or hospital institutional procurement data to any third party.</strong></p>

<h2>Payment Information Security</h2>
<p>All online payments are securely processed through Razorpay via 256-bit SSL encryption adhering to PCI-DSS Level 1 compliance. ANR Hospital Garments never captures, stores, or processes complete credit card numbers, CVV, or banking passwords on our local servers.</p>

<h2>Contacting Our Data Grievance Desk</h2>
<p>For data access requests, address updates, or privacy concerns, please reach out to our Bangalore administration desk via our Contact Us page or email us directly.</p>`,
  },
};

module.exports = { POLICY_DEFAULTS };
