import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import type { BookingRecord } from '../models/transit.ts';
import { formatDuration } from './transitEngine.ts';

export function buildTicketQrPayload(booking: BookingRecord): string {
  const seatList = (booking.passengers ?? []).map((p) => p.seatNumber).join(',');
  return [
    'ZTRANSIT-ETICKET',
    `PNR:${booking.pnr}`,
    `SVC:${booking.serviceNumber}`,
    `OP:${booking.operatorName}`,
    `DATE:${booking.travelDate}`,
    `SEATS:${seatList || booking.seatCount}`,
    `STATUS:${booking.bookingStatus}`,
  ].join('|');
}

export async function generateTicketQrDataUrl(booking: BookingRecord): Promise<string> {
  return QRCode.toDataURL(buildTicketQrPayload(booking), {
    width: 240,
    margin: 1,
    color: {
      dark: '#101827',
      light: '#FFFFFF',
    },
  });
}

export async function downloadTicketPdf(booking: BookingRecord): Promise<void> {
  if (booking.bookingStatus !== 'CONFIRMED') {
    throw new Error('E-Ticket PDF download is only available for confirmed bookings.');
  }

  const qrDataUrl = await generateTicketQrDataUrl(booking);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  // Header band
  doc.setFillColor(16, 24, 39); // #101827
  doc.rect(0, 0, 210, 36, 'F');

  doc.setTextColor(0, 191, 165); // #00BFA5
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('ZTRANSIT', 15, 17);

  doc.setTextColor(226, 232, 240);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('One Nation. Every Journey. One Platform.', 15, 24);
  doc.text(
    booking.isSandbox
      ? 'SANDBOX BOOKING E-TICKET (TEST MODE)'
      : 'CONFIRMED BUS E-TICKET',
    15,
    30,
  );

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`PNR: ${booking.pnr}`, 195, 17, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Status: ${booking.bookingStatus}`, 195, 24, { align: 'right' });
  doc.text(`Booked: ${new Date(booking.createdAt).toLocaleDateString('en-IN')}`, 195, 30, {
    align: 'right',
  });

  // Journey summary card
  doc.setFillColor(244, 247, 250);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(15, 44, 130, 52, 3, 3, 'FD');

  doc.setTextColor(100, 116, 139);
  doc.setFontSize(8);
  doc.text('JOURNEY CORRIDOR', 21, 52);

  doc.setTextColor(16, 24, 39);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(`${booking.originName} -> ${booking.destinationName}`, 21, 60);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `${booking.originState} to ${booking.destinationState} · ${booking.journeyType.replace('_', ' ').toUpperCase()}`,
    21,
    66,
  );

  doc.setTextColor(16, 24, 39);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`${booking.operatorName} (${booking.serviceNumber})`, 21, 75);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`${booking.busName} · ${booking.busCategory}`, 21, 81);
  doc.text(
    `Travel Date: ${booking.travelDate}   |   Dep: ${booking.departureTime}   |   Arr: ${booking.arrivalTime} (${formatDuration(booking.durationMinutes)})`,
    21,
    89,
  );

  // QR Code box
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(151, 44, 44, 52, 3, 3, 'S');
  doc.addImage(qrDataUrl, 'PNG', 155, 47, 36, 36);
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('SCAN FOR VERIFICATION', 173, 91, { align: 'center' });

  // Boarding & Dropping
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(16, 24, 39);
  doc.text('Boarding & Dropping Points', 15, 108);

  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(15, 112, 180, 24, 2, 2, 'S');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('BOARDING POINT', 21, 119);
  doc.text('DROPPING POINT', 110, 119);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(16, 24, 39);
  doc.text(booking.boardingPoint, 21, 127, { maxWidth: 82 });
  doc.text(booking.droppingPoint, 110, 127, { maxWidth: 80 });

  // Passenger table
  let y = 148;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Passenger Manifest', 15, y);
  y += 5;

  doc.setFillColor(244, 247, 250);
  doc.rect(15, y, 180, 8, 'F');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('SEAT', 19, y + 5.5);
  doc.text('PASSENGER NAME', 42, y + 5.5);
  doc.text('AGE / GENDER', 112, y + 5.5);
  doc.text('CONTACT', 152, y + 5.5);
  y += 8;

  const passengers = booking.passengers ?? [];
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(16, 24, 39);
  for (const p of passengers) {
    doc.setDrawColor(226, 232, 240);
    doc.line(15, y + 8, 195, y + 8);
    doc.setFont('helvetica', 'bold');
    doc.text(p.seatNumber, 19, y + 5.5);
    doc.setFont('helvetica', 'normal');
    doc.text(p.fullName, 42, y + 5.5, { maxWidth: 66 });
    doc.text(`${p.age} / ${p.gender}`, 112, y + 5.5);
    doc.text(p.mobile || booking.contactPhone, 152, y + 5.5);
    y += 9;
  }

  // Fare & payment verification
  y += 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(16, 24, 39);
  doc.text('Payment & Fare Summary', 15, y);
  y += 5;

  const latestPayment = booking.payments?.[0];
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(15, y, 180, 32, 2, 2, 'S');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Base Fare: INR ${booking.baseFare}`, 21, y + 8);
  doc.text(`GST & Fees: INR ${booking.taxAmount}`, 21, y + 15);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(16, 24, 39);
  doc.text(`Total Paid: INR ${booking.totalAmount}`, 21, y + 24);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(`Payment Status: ${booking.paymentStatus}`, 110, y + 8);
  doc.text(`Order ID: ${latestPayment?.razorpayOrderId || 'N/A'}`, 110, y + 15);
  doc.text(
    `Payment Ref: ${latestPayment?.razorpayPaymentId || 'Verified'} (${latestPayment?.method?.toUpperCase() || 'UPI'})`,
    110,
    y + 22,
  );
  doc.text(
    `Signature Verified: ${latestPayment?.signatureVerified ? 'YES (HMAC-SHA256)' : 'PENDING'}`,
    110,
    y + 28,
  );

  // Footer
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Please carry a valid Government photo ID (Aadhaar / PAN / Driving License / Passport) during boarding.',
    15,
    274,
  );
  doc.text(
    booking.isSandbox
      ? 'Note: Generated via ZTransit Sandbox Booking Adapter for testing and demonstration.'
      : `Provider: ${booking.providerName} · Contact: ${booking.contactEmail}`,
    15,
    280,
  );

  doc.save(`ZTransit-Ticket-${booking.pnr}.pdf`);
}
