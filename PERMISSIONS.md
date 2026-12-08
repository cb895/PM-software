# MetabolicTrack Lab PM — Permissions Reference

Last updated: September 3, 2026

## Roles

| Role | Email | Person |
|---|---|---|
| `ops_manager` | cb@metabolictrack.com | Chris Bagley |
| `ceo` | kj@metabolictrack.com | Kevin Jones |
| `qm_director` | kc@metabolictrack.com | Kaytlyn Crowe |
| `lab_tech` | ad@metabolictrack.com | Andrew Dimis |
| `lab_tech` | pw@metabolictrack.com | Patricia Walker |
| `lab_tech` | el@metabolictrack.com  | Emma Claire |

---

## Permissions Matrix

### Projects
| Action | lab_tech | qm_director | ceo | ops_manager |
|---|---|---|---|---|
| View all projects | ✅ | ✅ | ✅ | ✅ |
| Create project | — | — | — | ✅ |
| Edit project | — | — | — | ✅ |
| Add phases | — | — | — | ✅ |
| Deactivate project | — | — | — | ✅ |

### Dashboard
| Action | lab_tech | qm_director | ceo | ops_manager |
|---|---|---|---|---|
| View | ✅ | ✅ | ✅ | ✅ |
| Missing logs count (stat card only — via `GET /dashboard/stats`) | — | — | ✅ | ✅ |

The Dashboard's "Missing logs" stat card shows a bare count to ceo and
ops_manager, computed inline by `GET /dashboard/stats` (nulled out
server-side for other roles). It does NOT show who is missing — that
detail (names, via `GET /daily-logs/missing`) is ops_manager-only; see
Daily Logs below. These are two different endpoints backing two
different pieces of UI, not conflicting rules for the same feature.

### Validation & release
| Action | lab_tech | qm_director | ceo | ops_manager |
|---|---|---|---|---|
| View studies, lots, submissions | ✅ | ✅ | ✅ | ✅ |
| Create / edit studies, lots, submissions | — | ✅ | ✅ | ✅ |
| Approve a study (sets outcome, locks record) | — | ✅ | — | — |
| Release / reject a lot | — | ✅ | — | — |
| Delete (unapproved study, unreleased lot, submission) | — | — | — | ✅ |

QM sign-off is deliberately limited to `qm_director` so quality decisions
stay independent of the people running the work. A study can only be
approved from **Data review** with a result summary recorded; a lot can
only be released from **QC testing** / **On hold** with QC results
recorded, and a rejection needs a reason. Approved studies and
released/rejected lots are locked (notes only). Moving a study to Data
review or a lot to QC testing notifies the QM; QM decisions notify the
ops manager.

### Purchase Orders
| Action | lab_tech | qm_director | ceo | ops_manager |
|---|---|---|---|---|
| Submit new request | ✅ | ✅ | ✅ | ✅ |
| View all POs | ✅ all | ✅ all | ✅ all | ✅ all |
| Approve / reject | — | ✅ | ✅ | ✅ |
| Update status | — | ✅ | ✅ | ✅ |

### Suppliers
| Action | lab_tech | qm_director | ceo | ops_manager |
|---|---|---|---|---|
| View supplier list & details | ✅ | ✅ | ✅ | ✅ |
| Add / edit supplier records | — | ✅ | — | ✅ |
| View portal credentials | — | ✅ | ✅ | ✅ |
| Edit portal credentials | — | — | — | ✅ |

### Consumables
| Action | lab_tech | qm_director | ceo | ops_manager |
|---|---|---|---|---|
| View inventory | ✅ | ✅ | ✅ | ✅ |
| Add new item | ✅ | ✅ | ✅ | ✅ |
| Edit item details | ✅ | ✅ | ✅ | ✅ |
| Manual stock override | — | — | — | ✅ |
| View transaction history | ✅ | ✅ | ✅ | ✅ |

Live stock is not adjusted by hand in the normal flow — it's decremented
automatically when a daily log is submitted (see Daily Logs below), based
on the consumables recorded against each project entry that day. The
ops_manager-only "Manual stock override" (`POST /consumables/{id}/adjust`)
exists for corrections, physical counts, and restocks that didn't come
through a PO receipt.

### Daily Logs
| Action | lab_tech | qm_director | ceo | ops_manager |
|---|---|---|---|---|
| Submit own log | ✅ | ✅ | ✅ | ✅ |
| View all logs | ✅ | ✅ | ✅ | ✅ |
| See who's missing a log (names, via `GET /daily-logs/missing`) | — | — | — | ✅ |

Submitting a log is what moves live inventory: any consumables recorded
against a project entry are decremented from `consumables.current_stock`
when the log is submitted (`POST /daily-logs/today/submit`), and a
matching `consumable_transactions` row is recorded. Draft saves
(`POST /daily-logs/today/entries`) do not touch stock — only submit does,
and only once per log. Submitting is blocked if the log's consumables
would take any item's stock negative.

### Tasks & Gantt Chart
| Action | lab_tech | qm_director | ceo | ops_manager |
|---|---|---|---|---|
| View tasks & Gantt | ✅ | ✅ | ✅ | ✅ |
| Create new tasks | — | — | ✅ | ✅ |
| Edit tasks / update status | — | — | ✅ | ✅ |
| Review delay proposals | — | — | ✅ | ✅ |

### Budget Tracker
| Action | lab_tech | qm_director | ceo | ops_manager |
|---|---|---|---|---|
| View budget & phases | — | — | ✅ | ✅ |
| Set / edit budget amounts | — | — | ✅ | ✅ |
| View budget entries | — | — | ✅ | ✅ |
| Add manual entry | — | — | ✅ | ✅ |

### KPI Tracking
| Action | lab_tech | qm_director | ceo | ops_manager |
|---|---|---|---|---|
| View KPI dashboard | — | — | ✅ | ✅ |
| Add KPI targets | — | — | ✅ | ✅ |
| Compute KPIs | — | — | ✅ | ✅ |
| Deactivate targets | — | — | ✅ | ✅ |

### Weekly Reports
| Action | lab_tech | qm_director | ceo | ops_manager |
|---|---|---|---|---|
| View published reports | ✅ | ✅ | ✅ | ✅ |
| Generate report draft | — | — | ✅ | ✅ |
| Write executive summary | — | — | ✅ | ✅ |
| Add per-project notes | — | — | ✅ | ✅ |
| Publish report | — | — | ✅ | ✅ |

---


### HR Portal
| Action | lab_tech | qm_director | ceo | ops_manager |
|---|---|---|---|---|
| View in/out board | ✅ | ✅ | ✅ | ✅ |
| Update own status | ✅ | ✅ | ✅ | ✅ |
| Update any user's status | — | — | — | ✅ |
| View team calendar | ✅ | ✅ | ✅ | ✅ |
| Create calendar events | ✅ | ✅ | ✅ | ✅ |
| Submit time off request | ✅ | ✅ | ✅ | ✅ |
| Approve / deny leave | — | — | — | ✅ |
| View own leave balance | ✅ | ✅ | ✅ | ✅ |
| View all leave balances | — | — | — | ✅ |
| Edit leave balances | — | — | — | ✅ |
| Patricia's schedule override | PW only | — | — | ✅ |

## Implementation Details

### Backend — `core/security.py`

```python
require_po_approver        = require_roles("ops_manager", "ceo", "qm_director")
require_supplier_editor    = require_roles("ops_manager", "qm_director")
require_credentials_access = require_roles("ops_manager", "ceo", "qm_director")
require_task_editor        = require_roles("ops_manager", "ceo")
require_budget_access      = require_roles("ops_manager", "ceo")
require_kpi_access         = require_roles("ops_manager", "ceo")
require_kpi_manager        = require_roles("ops_manager", "ceo")
require_report_manager     = require_roles("ops_manager", "ceo")
```

### Frontend — role checks use `hasRole()` from `AuthContext`

```js
// Examples
hasRole('ops_manager', 'ceo', 'qm_director')  // PO approve button
hasRole('ops_manager', 'qm_director')          // Supplier edit button
hasRole('ops_manager', 'ceo')                  // Task create/edit, Budget, KPI
hasRole('ops_manager')                         // Report generate/publish, KPI manage
```

### Sidebar nav visibility (AppLayout.js)
- Budget and KPI tabs only visible to `ops_manager` and `ceo`
- All other tabs visible to all roles

---

## Adding a New Role

1. Add the value to the `user_role` enum in PostgreSQL
2. Add the role to relevant `require_roles()` calls in `core/security.py`
3. Update `NAV_ITEMS` in `AppLayout.js` if the role needs different nav visibility
4. Update `hasRole()` checks in relevant page components
5. Update this document
