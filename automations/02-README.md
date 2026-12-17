# Missed Call → Text-Back → AI Receptionist → Booking (n8n + Twilio + Claude + Cal.com + GHL)

**What it does:** when an inbound call is missed, texts the caller back within seconds (respecting quiet hours and a 24-hour per-caller cap), then runs a short SMS conversation with an AI receptionist that only offers real open slots pulled live from the calendar, books the appointment, tags the contact in GoHighLevel, and honors STOP instantly.

**Design choices a hiring manager will care about**

- Two entry points (call-status webhook, inbound-SMS webhook) share one workflow and one per-caller memory, so the receptionist knows it already texted this person.
- TCPA hygiene: STOP/UNSUBSCRIBE handled before any model call; quiet hours 9pm–8am Central; one unsolicited text-back per caller per day.
- The model can only book slots that the calendar API returned; the booking call is made by the workflow, not the model. No invented availability.
- Caller text is sanitized and passed as data; the system prompt forbids prices and guarantees.
- Graceful degradation: calendar outage → model still replies, no booking; CRM outage → caller still gets TwiML reply.
- Secrets stay in n8n credentials; business config in `$env`.

**Env:** `TWILIO_ACCOUNT_SID`, `BUSINESS_NAME`, `CAL_API_BASE` (e.g. `https://api.cal.com/v2`), `CAL_EVENT_TYPE_ID`, `GHL_LOCATION_ID`. Point Twilio's number status callback at `/webhook/twilio/call-status` and the messaging webhook at `/webhook/twilio/inbound-sms`.

Built by Ethan Paulson · [infinityrift.com](https://infinityrift.com) · [LinkedIn](https://www.linkedin.com/in/ethan-paulson-mba/)
