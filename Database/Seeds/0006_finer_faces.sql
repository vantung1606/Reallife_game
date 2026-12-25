-- More ways to shape a face and a body, and faces for the residents that make use of them.
INSERT INTO appearance_parameters(key,category,unit,min_value,max_value,default_value,step) VALUES
('eyes.color','face','ratio',0,1,0.25,0.01),('face.eyelid','face','blend',-1,1,0,0.05),('face.eye_height','face','blend',-1,1,0,0.05),('face.brow_angle','face','blend',-1,1,0,0.05),
('face.nose_bridge','face','blend',-1,1,0,0.05),('face.nose_tip','face','blend',-1,1,0,0.05),('face.nostrils','face','blend',-1,1,0,0.05),('face.mouth_corner','face','blend',-1,1,0,0.05),
('face.cheeks','face','blend',-1,1,0,0.05),('face.chin_height','face','blend',-1,1,0,0.05),
('body.neck_ratio','body','ratio',0.85,1.2,1,0.01),('body.hand_ratio','body','ratio',0.9,1.1,1,0.01),('body.upperarm_ratio','body','ratio',0.85,1.2,1,0.01),('body.thigh_ratio','body','ratio',0.85,1.2,1,0.01),('body.calf_ratio','body','ratio',0.85,1.2,1,0.01)
ON CONFLICT DO NOTHING;
-- Each value comes from the resident's own id, so everyone gets a face of their own that stays the same.
WITH fresh AS (
  SELECT n.id, jsonb_object_agg(k.key, round((k.low + (k.high - k.low) * (get_byte(decode(md5(n.id::text || k.key), 'hex'), 0) + get_byte(decode(md5(n.id::text || k.key), 'hex'), 1)) / 510.0)::numeric, 2)) AS look
  FROM npc_profiles n CROSS JOIN (VALUES ('eyes.color',0.0,0.5),('face.eyelid',-0.9,0.6),('face.eye_height',-0.7,0.6),('face.brow_angle',-0.7,0.7),('face.nose_bridge',-0.8,0.6),('face.nose_tip',-0.7,0.7),('face.nostrils',-0.6,0.8),('face.mouth_corner',-0.5,0.7),
    ('face.cheeks',-0.8,0.9),('face.chin_height',-0.7,0.7),('face.chin',-0.7,0.7),('face.head_shape',-0.8,0.8),('face.forehead',-0.6,0.6),('face.brow_height',-0.6,0.6),('face.eye_spacing',-0.6,0.6),('face.eye_tilt',-0.6,0.7),('face.nose_length',-0.6,0.6),('face.mouth_width',-0.6,0.6),
    ('skin.undertone',-0.5,0.7),('hair.color_hue',14.0,34.0),('body.shoulder_ratio',0.92,1.08),('body.hip_ratio',0.92,1.12),('body.waist_ratio',0.9,1.12),('body.neck_ratio',0.9,1.12)) AS k(key, low, high)
  WHERE n.role = 'civilian' GROUP BY n.id)
UPDATE npc_profiles n SET appearance = n.appearance || fresh.look FROM fresh WHERE fresh.id = n.id;
