-- =============================================================
-- Project templates: diagnostic test launch + lab relocation,
-- and the Portland move project built from the relocation template
--
-- 1. Template "Diagnostic test launch — lateral flow"
--    Apply it from Tasks → Templates to the TB test project (or any
--    future assay). Offsets are days from the project start date.
-- 2. Template "Lab relocation"
--    Reusable move plan.
-- 3. Project PDX-MOVE "Lab relocation — Cleveland to Portland",
--    created from template 2 with a 4 Jan 2027 start, targeting an
--    April 2027 cutover and wrap-up by end of May 2027.
--    The dates are a starting point: adjust them once Hemex confirms
--    the lease and fit-out dates.
--
-- Safe to re-run: each template / the project is skipped if it already
-- exists (matched by template name / project code).
--
-- Usage:
--   docker cp 17_launch_template_and_portland_move.sql labpm_db:/17.sql
--   docker compose exec db psql -U labpm_user labpm -f /17.sql
-- =============================================================

\echo 'Adding launch + relocation templates and PDX-MOVE project...'

DO $$
DECLARE
    v_owner     INTEGER;
    v_tpl       INTEGER;
    v_project   INTEGER;
    v_base      DATE := DATE '2027-01-04';
BEGIN
    SELECT id INTO v_owner FROM users
    WHERE role = 'ops_manager' AND is_active = TRUE ORDER BY id LIMIT 1;

    -- ---------------------------------------------------------
    -- 1. Diagnostic test launch template
    -- ---------------------------------------------------------
    IF NOT EXISTS (SELECT 1 FROM project_templates WHERE name = 'Diagnostic test launch — lateral flow') THEN
        INSERT INTO project_templates (name, description, created_by)
        VALUES ('Diagnostic test launch — lateral flow',
                'Design freeze through commercial launch for a lateral flow assay: '
                'analytical and diagnostic validation, regulatory approval, quality '
                'system readiness, manufacturing scale-up and market launch.',
                v_owner)
        RETURNING id INTO v_tpl;

        INSERT INTO project_template_tasks
            (template_id, task_group, title, description, priority, offset_days, estimated_days, sort_order)
        SELECT v_tpl, g, t, d, p::VARCHAR, o, e, ROW_NUMBER() OVER ()
        FROM (VALUES
            -- Design freeze & transfer
            ('1. Design freeze & transfer', 'Freeze assay design and antigen / antibody panel', 'Lock formulation, membrane, conjugate and line positions. Record in design history.', 'high', 0, 14),
            ('1. Design freeze & transfer', 'Finalise bill of materials and critical reagent specs', NULL, 'high', 7, 14),
            ('1. Design freeze & transfer', 'Qualify second source for critical materials', 'Antigen, conjugate, membrane, sample pad.', 'normal', 14, 45),
            ('1. Design freeze & transfer', 'Write manufacturing SOPs and batch records', NULL, 'high', 14, 30),
            ('1. Design freeze & transfer', 'Build 3 pilot lots', 'Use for analytical validation and stability.', 'high', 35, 30),
            -- Analytical validation
            ('2. Analytical validation', 'Limit of detection study', 'Log as a validation study (type: limit of detection).', 'high', 65, 21),
            ('2. Analytical validation', 'Analytical specificity / cross-reactivity panel', 'Include related organisms and vaccinated-animal samples where relevant.', 'high', 65, 30),
            ('2. Analytical validation', 'Repeatability and reproducibility (operators, lots, days)', NULL, 'high', 86, 30),
            ('2. Analytical validation', 'Interference study (haemolysis, lipaemia, sample age)', NULL, 'normal', 86, 21),
            ('2. Analytical validation', 'Start real-time and accelerated stability', 'Runs in the background; set claim from data.', 'high', 70, 365),
            ('2. Analytical validation', 'Reader / visual interpretation study', NULL, 'normal', 100, 21),
            -- Diagnostic validation
            ('3. Diagnostic validation', 'Source reference sample panel (known positives / negatives)', 'Agree reference standard and sample access with partners.', 'critical', 30, 90),
            ('3. Diagnostic validation', 'Diagnostic sensitivity / specificity study', 'Log as a validation study (type: diagnostic performance).', 'critical', 120, 60),
            ('3. Diagnostic validation', 'Field trial with partner farms / vets', NULL, 'high', 150, 90),
            ('3. Diagnostic validation', 'Statistical analysis and validation report', NULL, 'high', 240, 30),
            -- Regulatory
            ('4. Regulatory', 'Confirm regulatory pathway with target-market authorities', 'Who approves, what evidence, any permission needed for field use.', 'critical', 0, 30),
            ('4. Regulatory', 'Apply for permissions needed to run field studies', 'Track under Validation → Regulatory submissions.', 'critical', 30, 60),
            ('4. Regulatory', 'Prepare validation dossier', NULL, 'high', 240, 45),
            ('4. Regulatory', 'Submit for approval / registration', NULL, 'critical', 285, 7),
            ('4. Regulatory', 'Respond to regulator questions', NULL, 'high', 292, 60),
            -- Quality system
            ('5. Quality system', 'Design history file complete and reviewed', NULL, 'high', 240, 30),
            ('5. Quality system', 'Lot release procedure and QC acceptance criteria', NULL, 'high', 60, 30),
            ('5. Quality system', 'Labelling, instructions for use and packaging', NULL, 'high', 180, 45),
            ('5. Quality system', 'Shipping / cold-chain validation to target market', NULL, 'normal', 200, 45),
            ('5. Quality system', 'Complaint handling and vigilance process', NULL, 'normal', 260, 30),
            -- Manufacturing scale-up
            ('6. Manufacturing', 'Scale-up and process validation lots', NULL, 'high', 220, 60),
            ('6. Manufacturing', 'Set up inventory, reorder points and supplier agreements', NULL, 'normal', 250, 30),
            ('6. Manufacturing', 'First commercial lot released by QM', 'Release under Validation → Lot release.', 'critical', 330, 14),
            -- Commercial launch
            ('7. Commercial launch', 'Pricing and distribution model', NULL, 'normal', 180, 30),
            ('7. Commercial launch', 'Sign distributor / channel partners', NULL, 'high', 210, 90),
            ('7. Commercial launch', 'Marketing materials and technical data sheet', NULL, 'normal', 270, 45),
            ('7. Commercial launch', 'Customer / vet training materials', NULL, 'normal', 300, 30),
            ('7. Commercial launch', 'Launch', NULL, 'critical', 345, 1)
        ) AS v(g, t, d, p, o, e);
    END IF;

    -- ---------------------------------------------------------
    -- 2. Lab relocation template
    -- ---------------------------------------------------------
    SELECT id INTO v_tpl FROM project_templates WHERE name = 'Lab relocation';
    IF v_tpl IS NULL THEN
        INSERT INTO project_templates (name, description, created_by)
        VALUES ('Lab relocation',
                'Moving a working lab to a new site: planning, facility readiness, '
                'quality change control, cold-chain transfer of samples, equipment '
                'decommission / requalification, admin and cutover.',
                v_owner)
        RETURNING id INTO v_tpl;

        INSERT INTO project_template_tasks
            (template_id, task_group, title, description, priority, offset_days, estimated_days, sort_order)
        SELECT v_tpl, g, t, d, p::VARCHAR, o, e, ROW_NUMBER() OVER ()
        FROM (VALUES
            -- Planning
            ('1. Planning', 'Confirm new lab space, lease and move-in date', 'With the space partner. Everything else keys off this date.', 'critical', 0, 21),
            ('1. Planning', 'Set move budget', NULL, 'high', 0, 14),
            ('1. Planning', 'Full inventory: equipment, samples, reagents, chemicals, records', NULL, 'high', 7, 14),
            ('1. Planning', 'Get quotes and book a life-science mover', 'Specialist mover for instruments and temperature-controlled goods.', 'high', 14, 21),
            ('1. Planning', 'Plan R&D around the downtime window', 'Front-load critical experiments; pause long studies cleanly.', 'high', 14, 14),
            ('1. Planning', 'Notify suppliers, customers and partners of the move and new address', NULL, 'normal', 60, 14),
            -- Facility readiness
            ('2. Facility readiness', 'Lab fit-out complete and signed off', 'Benches, sinks, eyewash, ventilation / fume hoods, power.', 'critical', 21, 70),
            ('2. Facility readiness', 'Utilities, internet and phones live', NULL, 'high', 70, 14),
            ('2. Facility readiness', 'Local permits, biosafety and hazardous materials requirements', 'City / county / state requirements for the new site.', 'critical', 14, 60),
            ('2. Facility readiness', 'Chemical and biohazard waste contracts at new site', NULL, 'high', 60, 21),
            ('2. Facility readiness', 'Security, access control and alarms (incl. freezer alarms)', NULL, 'normal', 75, 14),
            -- Quality
            ('3. Quality', 'Raise change control for the relocation', 'Quality manager owns. Covers scope, risks, requalification plan.', 'critical', 7, 7),
            ('3. Quality', 'Equipment requalification plan (IQ / OQ / PQ as needed)', NULL, 'high', 14, 21),
            ('3. Quality', 'Update QMS documents, SOPs and addresses for new site', NULL, 'normal', 60, 30),
            ('3. Quality', 'Book calibration / service visits at new site', NULL, 'normal', 60, 14),
            ('3. Quality', 'Post-move verification runs and close change control', NULL, 'high', 105, 21),
            -- Samples & materials
            ('4. Samples & materials', 'Cold-chain shipping plan (frozen, refrigerated, dry ice)', 'Temperature loggers on every shipper; chain of custody.', 'critical', 45, 21),
            ('4. Samples & materials', 'Use up or dispose of expired / unneeded reagents', NULL, 'normal', 60, 21),
            ('4. Samples & materials', 'Ship hazardous materials with correct paperwork', NULL, 'high', 91, 7),
            ('4. Samples & materials', 'Receive, check temperature logs and re-shelve at new site', NULL, 'high', 98, 5),
            -- Equipment
            ('5. Equipment', 'Schedule vendor decommission for sensitive instruments', NULL, 'high', 60, 14),
            ('5. Equipment', 'Pack and ship equipment', NULL, 'high', 91, 7),
            ('5. Equipment', 'Reinstall and requalify equipment at new site', NULL, 'critical', 99, 14),
            -- Business & admin
            ('6. Business & admin', 'State payroll and employer registration for new location', NULL, 'high', 0, 30),
            ('6. Business & admin', 'Update insurance, licences and registrations to new address', NULL, 'normal', 60, 30),
            ('6. Business & admin', 'Staff relocation support and timeline', NULL, 'normal', 0, 90),
            ('6. Business & admin', 'Close out or keep registrations in the old state', NULL, 'normal', 120, 30),
            -- Cutover
            ('7. Cutover', 'Last day of lab work at old site', NULL, 'critical', 88, 1),
            ('7. Cutover', 'First day of lab work at new site', NULL, 'critical', 112, 1),
            ('7. Cutover', 'Resume paused projects and confirm timelines', NULL, 'high', 112, 7),
            ('7. Cutover', 'Old site decontamination, clean-out and handback', NULL, 'high', 95, 21)
        ) AS v(g, t, d, p, o, e);
    END IF;

    -- ---------------------------------------------------------
    -- 3. PDX-MOVE project from the relocation template
    -- ---------------------------------------------------------
    IF NOT EXISTS (SELECT 1 FROM projects WHERE code = 'PDX-MOVE') THEN
        INSERT INTO projects (code, name, description, client, start_date, end_date, is_active, created_by)
        VALUES ('PDX-MOVE', 'Lab relocation — Cleveland to Portland',
                'Move the company and lab from Cleveland to Portland in spring 2027. '
                'Lab space being secured with Hemex. Dates are a first draft — '
                're-base once the lease and fit-out dates are confirmed.',
                'Internal', v_base, DATE '2027-05-28', TRUE, v_owner)
        RETURNING id INTO v_project;

        INSERT INTO tasks
            (project_id, title, description, task_group, priority, status,
             planned_start, planned_end, created_by)
        SELECT v_project, ptt.title, ptt.description, ptt.task_group,
               ptt.priority::priority_level, 'not_started',
               v_base + COALESCE(ptt.offset_days, 0),
               v_base + COALESCE(ptt.offset_days, 0) + COALESCE(ptt.estimated_days, 1),
               v_owner
        FROM project_template_tasks ptt
        WHERE ptt.template_id = v_tpl
        ORDER BY ptt.sort_order, ptt.id;

        -- Milestones
        UPDATE tasks SET is_milestone = TRUE
        WHERE project_id = v_project
          AND title IN ('Last day of lab work at old site', 'First day of lab work at new site');
    END IF;
END $$;

\echo 'Done.'
SELECT name, (SELECT COUNT(*) FROM project_template_tasks t WHERE t.template_id = pt.id) AS tasks
FROM project_templates pt
WHERE name IN ('Diagnostic test launch — lateral flow', 'Lab relocation');
SELECT code, name, start_date, end_date,
       (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id) AS tasks
FROM projects p WHERE code = 'PDX-MOVE';
