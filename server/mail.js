import nodemailer from 'nodemailer'

export const mailReady = () => !!process.env.SMTP_HOST

export async function sendMail(org, to, subject, body) {
  const port = +process.env.SMTP_PORT || 587
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST, port, secure: port === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined
  })
  await transport.sendMail({ from: `"${org.name.replace(/"/g, '')}" <${process.env.SMTP_FROM || process.env.SMTP_USER}>`, to, replyTo: org.email, subject, ...(typeof body === 'string' ? { text: body } : body) })
}
