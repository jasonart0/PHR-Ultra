# MaxCare endpoint-to-screen checklist

- Authentication: login, JWT/id-token normalization, session restore, unauthorized clearing, logout — implemented. Reset request/verify/complete and change password — implemented.
- Home: patient, vitals, vital graphs, allergies, problems, medications, insurance, practice, documents, appointment dates — integrated with independent failure states.
- Appointments: dates and paginated records merged; new/reschedule review/save and telehealth selection implemented.
- Visits: encounter summary and verified detail sections integrated.
- Labs: order summary, results, report sections and attachment metadata integrated; binary download remains pending UI work.
- Messages: inbox, sent, conversation, attachment metadata and compose/send integrated; attachment upload/download and delete remain pending UI work.
- Profile: patient data integrated.
- Connected Apps: list integrated; confirmed revoke mutation remains pending UI work.
- Log: activity and login history integrated.
- Documents: production contract is not verified; keep read-only/unavailable rather than presenting local dummy data as synchronized.
