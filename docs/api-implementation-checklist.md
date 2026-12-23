# MaxCare endpoint-to-screen checklist

- Authentication: login, JWT/id-token normalization, session restore, unauthorized clearing, logout — implemented. Reset request/verify/complete and change password — implemented.
- Home: patient, vitals, vital graphs, allergies, problems, medications, insurance, practice, documents, appointment dates — integrated with independent failure states.
- Appointments: dates integrated; paginated merge, review/save and telehealth flow remain pending UI work.
- Visits: encounter summary integrated; verified detail endpoints remain pending UI work.
- Labs: order summary integrated; results, report sections, attachments and binary download remain pending UI work.
- Messages: inbox integrated; sent/conversation/compose/attachments/delete remain pending UI work.
- Profile: patient data integrated.
- Connected Apps: list integrated; confirmed revoke mutation remains pending UI work.
- Log: activity and login history integrated.
- Documents: production contract is not verified; keep read-only/unavailable rather than presenting local dummy data as synchronized.
