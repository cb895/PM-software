"""
routers/validation.py — Validation studies, lot release, regulatory submissions

View: all staff (not interns)
Create / edit studies, lots and submissions: ops_manager, ceo, qm_director
Approve a study report, release or reject a lot: qm_director only
  (quality sign-off stays independent of the people running the work)
Delete: ops_manager only
"""
from datetime import date
from typing import Optional, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import text

from core.database import get_db
from core.security import require_roles

router = APIRouter()

STAFF      = ("lab_tech", "ops_manager", "qm_director", "ceo")
EDITORS    = ("ops_manager", "ceo", "qm_director")
QM_ONLY    = ("qm_director",)

require_staff  = require_roles(*STAFF)
require_editor = require_roles(*EDITORS)
require_qm     = require_roles(*QM_ONLY)

StudyType = Literal[
    "limit_of_detection", "analytical_specificity", "cross_reactivity",
    "repeatability", "reproducibility", "interference", "stability",
    "diagnostic_performance", "field_trial", "usability", "other",
]
StudyStatus = Literal[
    "planned", "protocol_draft", "protocol_approved", "in_progress",
    "data_review", "complete", "cancelled",
]
Outcome   = Literal["pass", "fail", "inconclusive"]
LotStatus = Literal["in_production", "qc_testing", "on_hold", "released", "rejected"]
LotType   = Literal["pilot", "validation", "commercial"]
SubStatus = Literal[
    "planning", "drafting", "submitted", "under_review", "info_requested",
    "approved", "rejected", "withdrawn",
]


# ---------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------

async def _project_exists(db, project_id: int):
    r = await db.execute(text("SELECT 1 FROM projects WHERE id = :id"), {"id": project_id})
    if not r.scalar_one_or_none():
        raise HTTPException(404, "Project not found.")


async def _notify_role(db, role: str, ntype: str, title: str, message: str,
                       ref_id: int, ref_type: str, exclude_user: Optional[int] = None):
    await db.execute(text("""
        INSERT INTO notifications (recipient_id, notification_type, title, message,
                                   reference_id, reference_type)
        SELECT id, :ntype, :title, :message, :ref_id, :ref_type
        FROM users
        WHERE role = :role AND is_active = TRUE
          AND (CAST(:exclude AS INTEGER) IS NULL OR id != CAST(:exclude AS INTEGER))
    """), {"ntype": ntype, "title": title, "message": message, "ref_id": ref_id,
           "ref_type": ref_type, "role": role, "exclude": exclude_user})


# Columns that can't be cleared to NULL through a PATCH
REQUIRED_COLS = {"title", "study_type", "status", "product_name", "lot_type", "agency"}


async def _apply_update(db, table: str, row_id: int, data: dict, not_found: str):
    """UPDATE from a pydantic model dump. Column names come only from the
    model's own field names, never from user input."""
    for k in list(data):
        if k in REQUIRED_COLS and data[k] is None:
            del data[k]
    if not data:
        raise HTTPException(400, "No fields to update.")
    set_clause = ", ".join(f"{k} = :{k}" for k in data)
    data = {**data, "id": row_id}
    r = await db.execute(text(
        f"UPDATE {table} SET {set_clause}, updated_at = NOW() WHERE id = :id RETURNING id"
    ), data)
    if not r.scalar_one_or_none():
        raise HTTPException(404, not_found)


# ---------------------------------------------------------------
# Summary
# ---------------------------------------------------------------

@router.get("/summary")
async def validation_summary(
    project_id: Optional[int] = Query(None),
    db   = Depends(get_db),
    user = Depends(require_staff),
):
    params = {"pid": project_id}
    where  = "WHERE (CAST(:pid AS INTEGER) IS NULL OR project_id = CAST(:pid AS INTEGER))"
    studies = (await db.execute(text(f"""
        SELECT
            COUNT(*) FILTER (WHERE status != 'cancelled')                     AS total,
            COUNT(*) FILTER (WHERE status = 'complete' AND outcome = 'pass'
                             AND approved_at IS NOT NULL)                      AS passed,
            COUNT(*) FILTER (WHERE outcome = 'fail')                           AS failed,
            COUNT(*) FILTER (WHERE status IN ('in_progress','protocol_approved',
                                              'protocol_draft','data_review')) AS active,
            COUNT(*) FILTER (WHERE status = 'data_review')                     AS awaiting_review,
            COUNT(*) FILTER (WHERE planned_end < CURRENT_DATE
                             AND status NOT IN ('complete','cancelled'))       AS overdue
        FROM validation_studies {where}
    """), params)).mappings().one()
    lots = (await db.execute(text(f"""
        SELECT
            COUNT(*)                                       AS total,
            COUNT(*) FILTER (WHERE status = 'released')    AS released,
            COUNT(*) FILTER (WHERE status = 'qc_testing')  AS in_qc,
            COUNT(*) FILTER (WHERE status = 'on_hold')     AS on_hold,
            COUNT(*) FILTER (WHERE status = 'rejected')    AS rejected
        FROM lot_releases {where}
    """), params)).mappings().one()
    subs = (await db.execute(text(f"""
        SELECT
            COUNT(*) FILTER (WHERE status NOT IN ('withdrawn'))                  AS total,
            COUNT(*) FILTER (WHERE status IN ('submitted','under_review'))       AS pending,
            COUNT(*) FILTER (WHERE status = 'info_requested')                    AS info_requested,
            COUNT(*) FILTER (WHERE status = 'approved')                          AS approved
        FROM regulatory_submissions {where}
    """), params)).mappings().one()
    return {"studies": dict(studies), "lots": dict(lots), "submissions": dict(subs)}


# ---------------------------------------------------------------
# Validation studies
# ---------------------------------------------------------------

class StudyCreate(BaseModel):
    project_id:          int
    study_code:          str
    title:               str
    study_type:          StudyType = "other"
    protocol_ref:        Optional[str]  = None
    owner_id:            Optional[int]  = None
    planned_start:       Optional[date] = None
    planned_end:         Optional[date] = None
    sample_size:         Optional[int]  = None
    acceptance_criteria: Optional[str]  = None
    notes:               Optional[str]  = None


class StudyUpdate(BaseModel):
    title:               Optional[str]         = None
    study_type:          Optional[StudyType]   = None
    protocol_ref:        Optional[str]         = None
    owner_id:            Optional[int]         = None
    status:              Optional[StudyStatus] = None
    planned_start:       Optional[date]        = None
    planned_end:         Optional[date]        = None
    actual_start:        Optional[date]        = None
    actual_end:          Optional[date]        = None
    sample_size:         Optional[int]         = None
    acceptance_criteria: Optional[str]         = None
    result_summary:      Optional[str]         = None
    outcome:             Optional[Outcome]     = None
    notes:               Optional[str]         = None


class StudyApproval(BaseModel):
    outcome: Outcome
    notes:   Optional[str] = None


@router.get("/studies")
async def list_studies(
    project_id: Optional[int] = Query(None),
    db   = Depends(get_db),
    user = Depends(require_staff),
):
    r = await db.execute(text("""
        SELECT vs.*, p.code AS project_code, p.name AS project_name,
               o.full_name AS owner_name, a.full_name AS approved_by_name,
               (vs.planned_end < CURRENT_DATE
                AND vs.status NOT IN ('complete','cancelled')) AS is_overdue
        FROM validation_studies vs
        JOIN projects p    ON p.id = vs.project_id
        LEFT JOIN users o  ON o.id = vs.owner_id
        LEFT JOIN users a  ON a.id = vs.approved_by
        WHERE (CAST(:pid AS INTEGER) IS NULL OR vs.project_id = CAST(:pid AS INTEGER))
        ORDER BY vs.planned_start NULLS LAST, vs.study_code
    """), {"pid": project_id})
    return [dict(x) for x in r.mappings()]


@router.post("/studies", status_code=status.HTTP_201_CREATED)
async def create_study(body: StudyCreate, db=Depends(get_db), user=Depends(require_editor)):
    await _project_exists(db, body.project_id)
    code = body.study_code.strip().upper()
    if not code:
        raise HTTPException(400, "Study code is required.")
    dup = await db.execute(text("SELECT 1 FROM validation_studies WHERE study_code = :c"), {"c": code})
    if dup.scalar_one_or_none():
        raise HTTPException(400, f"Study code '{code}' already exists.")
    data = body.model_dump()
    data.update(study_code=code, created_by=user.id)
    r = await db.execute(text("""
        INSERT INTO validation_studies
            (project_id, study_code, title, study_type, protocol_ref, owner_id,
             planned_start, planned_end, sample_size, acceptance_criteria, notes, created_by)
        VALUES
            (:project_id, :study_code, :title, :study_type, :protocol_ref, :owner_id,
             :planned_start, :planned_end, :sample_size, :acceptance_criteria, :notes, :created_by)
        RETURNING id
    """), data)
    sid = r.scalar_one()
    await db.commit()
    return {"id": sid, "message": f"Study {code} created."}


@router.patch("/studies/{study_id}")
async def update_study(study_id: int, body: StudyUpdate,
                       db=Depends(get_db), user=Depends(require_editor)):
    data = body.model_dump(exclude_unset=True)
    cur = (await db.execute(text(
        "SELECT study_code, status, approved_at FROM validation_studies WHERE id = :id"
    ), {"id": study_id})).mappings().one_or_none()
    if not cur:
        raise HTTPException(404, "Study not found.")
    if cur["approved_at"] is not None and set(data) - {"notes"}:
        raise HTTPException(400, "This study has been approved by QM and is locked. "
                                 "Only notes can be changed.")
    if data.get("status") == "complete":
        raise HTTPException(400, "Studies are completed by QM approval, not by editing status.")
    await _apply_update(db, "validation_studies", study_id, data, "Study not found.")
    if data.get("status") == "data_review" and cur["status"] != "data_review":
        await _notify_role(db, "qm_director", "validation_review",
                           f"Study {cur['study_code']} ready for QM review",
                           "Data is in and awaiting your review and approval.",
                           study_id, "validation_study", exclude_user=user.id)
    await db.commit()
    return {"message": "Study updated."}


@router.post("/studies/{study_id}/approve")
async def approve_study(study_id: int, body: StudyApproval,
                        db=Depends(get_db), user=Depends(require_qm)):
    cur = (await db.execute(text(
        "SELECT study_code, status, approved_at, result_summary FROM validation_studies WHERE id = :id"
    ), {"id": study_id})).mappings().one_or_none()
    if not cur:
        raise HTTPException(404, "Study not found.")
    if cur["approved_at"] is not None:
        raise HTTPException(400, "Study is already approved.")
    if cur["status"] != "data_review":
        raise HTTPException(400, "Only studies in data review can be approved.")
    if not (cur["result_summary"] or "").strip():
        raise HTTPException(400, "Add a result summary before approving.")
    notes_sql = ("notes = CONCAT_WS(E'\\n', notes, CAST(:qm_note AS TEXT)),"
                 if body.notes else "")
    await db.execute(text(f"""
        UPDATE validation_studies
        SET status = 'complete', outcome = :outcome, approved_by = :uid,
            approved_at = NOW(), {notes_sql}
            actual_end = COALESCE(actual_end, CURRENT_DATE), updated_at = NOW()
        WHERE id = :id
    """), {"outcome": body.outcome, "uid": user.id, "id": study_id,
           **({"qm_note": f"QM approval: {body.notes}"} if body.notes else {})})
    await _notify_role(db, "ops_manager", "validation_approved",
                       f"Study {cur['study_code']} approved — {body.outcome}",
                       "QM has signed off this validation study.",
                       study_id, "validation_study", exclude_user=user.id)
    await db.commit()
    return {"message": f"Study approved with outcome '{body.outcome}'."}


@router.delete("/studies/{study_id}")
async def delete_study(study_id: int, db=Depends(get_db),
                       user=Depends(require_roles("ops_manager"))):
    r = await db.execute(text(
        "DELETE FROM validation_studies WHERE id = :id AND approved_at IS NULL RETURNING id"
    ), {"id": study_id})
    if not r.scalar_one_or_none():
        raise HTTPException(400, "Study not found, or already QM-approved (approved studies "
                                 "are kept as a record — cancel instead).")
    await db.commit()
    return {"message": "Study deleted."}


# ---------------------------------------------------------------
# Lot release
# ---------------------------------------------------------------

class LotCreate(BaseModel):
    project_id:       int
    lot_number:       str
    product_name:     str
    lot_type:         LotType = "pilot"
    manufacture_date: Optional[date] = None
    expiry_date:      Optional[date] = None
    quantity:         Optional[int]  = None
    unit:             Optional[str]  = "tests"
    notes:            Optional[str]  = None


class LotUpdate(BaseModel):
    product_name:      Optional[str]  = None
    lot_type:          Optional[LotType] = None
    manufacture_date:  Optional[date] = None
    expiry_date:       Optional[date] = None
    quantity:          Optional[int]  = None
    unit:              Optional[str]  = None
    status:            Optional[Literal["in_production", "qc_testing", "on_hold"]] = None
    qc_result_summary: Optional[str]  = None
    notes:             Optional[str]  = None


class LotDecision(BaseModel):
    decision: Literal["released", "rejected"]
    notes:    Optional[str] = None


@router.get("/lots")
async def list_lots(project_id: Optional[int] = Query(None),
                    db=Depends(get_db), user=Depends(require_staff)):
    r = await db.execute(text("""
        SELECT l.*, p.code AS project_code, d.full_name AS decision_by_name
        FROM lot_releases l
        JOIN projects p   ON p.id = l.project_id
        LEFT JOIN users d ON d.id = l.decision_by
        WHERE (CAST(:pid AS INTEGER) IS NULL OR l.project_id = CAST(:pid AS INTEGER))
        ORDER BY l.created_at DESC
    """), {"pid": project_id})
    return [dict(x) for x in r.mappings()]


@router.post("/lots", status_code=status.HTTP_201_CREATED)
async def create_lot(body: LotCreate, db=Depends(get_db), user=Depends(require_editor)):
    await _project_exists(db, body.project_id)
    lot = body.lot_number.strip().upper()
    if not lot:
        raise HTTPException(400, "Lot number is required.")
    dup = await db.execute(text("SELECT 1 FROM lot_releases WHERE lot_number = :l"), {"l": lot})
    if dup.scalar_one_or_none():
        raise HTTPException(400, f"Lot '{lot}' already exists.")
    if body.manufacture_date and body.expiry_date and body.expiry_date <= body.manufacture_date:
        raise HTTPException(400, "Expiry date must be after the manufacture date.")
    data = body.model_dump()
    data.update(lot_number=lot, created_by=user.id)
    r = await db.execute(text("""
        INSERT INTO lot_releases
            (project_id, lot_number, product_name, lot_type, manufacture_date,
             expiry_date, quantity, unit, notes, created_by)
        VALUES
            (:project_id, :lot_number, :product_name, :lot_type, :manufacture_date,
             :expiry_date, :quantity, :unit, :notes, :created_by)
        RETURNING id
    """), data)
    lid = r.scalar_one()
    await db.commit()
    return {"id": lid, "message": f"Lot {lot} created."}


@router.patch("/lots/{lot_id}")
async def update_lot(lot_id: int, body: LotUpdate,
                     db=Depends(get_db), user=Depends(require_editor)):
    data = body.model_dump(exclude_unset=True)
    cur = (await db.execute(text(
        "SELECT lot_number, status FROM lot_releases WHERE id = :id"
    ), {"id": lot_id})).mappings().one_or_none()
    if not cur:
        raise HTTPException(404, "Lot not found.")
    if cur["status"] in ("released", "rejected") and set(data) - {"notes"}:
        raise HTTPException(400, f"Lot is {cur['status']} and locked. Only notes can be changed.")
    await _apply_update(db, "lot_releases", lot_id, data, "Lot not found.")
    if data.get("status") == "qc_testing" and cur["status"] != "qc_testing":
        await _notify_role(db, "qm_director", "lot_qc",
                           f"Lot {cur['lot_number']} is in QC testing",
                           "Release or reject once QC results are in.",
                           lot_id, "lot_release", exclude_user=user.id)
    await db.commit()
    return {"message": "Lot updated."}


@router.post("/lots/{lot_id}/decision")
async def decide_lot(lot_id: int, body: LotDecision,
                     db=Depends(get_db), user=Depends(require_qm)):
    cur = (await db.execute(text(
        "SELECT lot_number, status, qc_result_summary FROM lot_releases WHERE id = :id"
    ), {"id": lot_id})).mappings().one_or_none()
    if not cur:
        raise HTTPException(404, "Lot not found.")
    if cur["status"] not in ("qc_testing", "on_hold"):
        raise HTTPException(400, "Only lots in QC testing or on hold can be released or rejected.")
    if body.decision == "released" and not (cur["qc_result_summary"] or "").strip():
        raise HTTPException(400, "Record the QC results before releasing the lot.")
    if body.decision == "rejected" and not (body.notes or "").strip():
        raise HTTPException(400, "Give a reason for rejecting the lot.")
    await db.execute(text("""
        UPDATE lot_releases
        SET status = :d, decision_by = :uid, decision_at = NOW(),
            decision_notes = :notes, updated_at = NOW()
        WHERE id = :id
    """), {"d": body.decision, "uid": user.id, "notes": body.notes, "id": lot_id})
    await _notify_role(db, "ops_manager", "lot_decision",
                       f"Lot {cur['lot_number']} {body.decision}",
                       body.notes or "QM decision recorded.",
                       lot_id, "lot_release", exclude_user=user.id)
    await db.commit()
    return {"message": f"Lot {cur['lot_number']} {body.decision}."}


@router.delete("/lots/{lot_id}")
async def delete_lot(lot_id: int, db=Depends(get_db),
                     user=Depends(require_roles("ops_manager"))):
    r = await db.execute(text(
        "DELETE FROM lot_releases WHERE id = :id AND status NOT IN ('released','rejected') RETURNING id"
    ), {"id": lot_id})
    if not r.scalar_one_or_none():
        raise HTTPException(400, "Lot not found, or already released/rejected (kept as a record).")
    await db.commit()
    return {"message": "Lot deleted."}


# ---------------------------------------------------------------
# Regulatory submissions
# ---------------------------------------------------------------

class SubmissionCreate(BaseModel):
    project_id:       int
    title:            str
    agency:           str
    submission_type:  Optional[str]  = None
    reference_number: Optional[str]  = None
    owner_id:         Optional[int]  = None
    status:           SubStatus      = "planning"
    target_date:      Optional[date] = None
    notes:            Optional[str]  = None


class SubmissionUpdate(BaseModel):
    title:            Optional[str]       = None
    agency:           Optional[str]       = None
    submission_type:  Optional[str]       = None
    reference_number: Optional[str]       = None
    owner_id:         Optional[int]       = None
    status:           Optional[SubStatus] = None
    target_date:      Optional[date]      = None
    submitted_date:   Optional[date]      = None
    decision_date:    Optional[date]      = None
    notes:            Optional[str]       = None


@router.get("/submissions")
async def list_submissions(project_id: Optional[int] = Query(None),
                           db=Depends(get_db), user=Depends(require_staff)):
    r = await db.execute(text("""
        SELECT s.*, p.code AS project_code, o.full_name AS owner_name,
               (s.target_date < CURRENT_DATE
                AND s.status IN ('planning','drafting')) AS is_overdue
        FROM regulatory_submissions s
        JOIN projects p   ON p.id = s.project_id
        LEFT JOIN users o ON o.id = s.owner_id
        WHERE (CAST(:pid AS INTEGER) IS NULL OR s.project_id = CAST(:pid AS INTEGER))
        ORDER BY s.target_date NULLS LAST, s.id
    """), {"pid": project_id})
    return [dict(x) for x in r.mappings()]


@router.post("/submissions", status_code=status.HTTP_201_CREATED)
async def create_submission(body: SubmissionCreate,
                            db=Depends(get_db), user=Depends(require_editor)):
    await _project_exists(db, body.project_id)
    data = body.model_dump()
    data["created_by"] = user.id
    r = await db.execute(text("""
        INSERT INTO regulatory_submissions
            (project_id, title, agency, submission_type, reference_number,
             owner_id, status, target_date, notes, created_by)
        VALUES
            (:project_id, :title, :agency, :submission_type, :reference_number,
             :owner_id, :status, :target_date, :notes, :created_by)
        RETURNING id
    """), data)
    sid = r.scalar_one()
    await db.commit()
    return {"id": sid, "message": "Submission added."}


@router.patch("/submissions/{sub_id}")
async def update_submission(sub_id: int, body: SubmissionUpdate,
                            db=Depends(get_db), user=Depends(require_editor)):
    data = body.model_dump(exclude_unset=True)
    if data.get("status") == "submitted" and "submitted_date" not in data:
        cur = (await db.execute(text(
            "SELECT submitted_date FROM regulatory_submissions WHERE id = :id"
        ), {"id": sub_id})).scalar_one_or_none()
        if cur is None:
            data["submitted_date"] = date.today()
    if data.get("status") in ("approved", "rejected") and "decision_date" not in data:
        data["decision_date"] = date.today()
    await _apply_update(db, "regulatory_submissions", sub_id, data, "Submission not found.")
    await db.commit()
    return {"message": "Submission updated."}


@router.delete("/submissions/{sub_id}")
async def delete_submission(sub_id: int, db=Depends(get_db),
                            user=Depends(require_roles("ops_manager"))):
    r = await db.execute(text(
        "DELETE FROM regulatory_submissions WHERE id = :id RETURNING id"
    ), {"id": sub_id})
    if not r.scalar_one_or_none():
        raise HTTPException(404, "Submission not found.")
    await db.commit()
    return {"message": "Submission deleted."}
