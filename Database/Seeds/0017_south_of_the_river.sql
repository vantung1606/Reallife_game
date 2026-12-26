-- District 6 on the south bank of the river: a village, rice fields along a stream, building land that fills up while people play, and an industrial park. Runs once.
CREATE FUNCTION pg_temp.plot(street uuid, code text, no int, kind text, place text, zone text, b box, unit int, sale boolean) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE lid uuid; pid uuid; oid uuid; price bigint := (area(b) * unit)::bigint;
BEGIN
  INSERT INTO locations(street_id,house_number,place_name,kind,position) VALUES (street,no::text,place,kind,center(b)) RETURNING id INTO lid;
  INSERT INTO land_parcels(parcel_code,location_id,bounds,area_m2,zoning_code,reference_price) VALUES (code,lid,b,area(b)::numeric,zone,price) RETURNING id INTO pid;
  INSERT INTO parcel_ownership(parcel_id,owner_type) VALUES (pid,'government') RETURNING id INTO oid;
  INSERT INTO property_certificates(ownership_id) VALUES (oid);
  IF sale THEN INSERT INTO property_listings(parcel_id,ownership_id,price) VALUES (pid,oid,price); END IF; RETURN pid;
END $$;
DO $$
DECLARE cid uuid; did uuid; wid uuid; pid uuid; st uuid[]; w int; s int; side int; n int; seq int; i int; no int[]; x0 float8; x float8; z float8; width float8; depth float8; b box; zone text; kind text; place text;
  wn text[] := ARRAY['Làng Nam Sông','Đồng Nam Sông','Khu Đô Thị Mới','Khu Công Nghiệp Nam Sông']; looks text[] := ARRAY['village','fields','new','works'];
  sn text[] := ARRAY['Bến Đò','Đình Làng','Cánh Đồng','Cầu Tre','Tương Lai','Khởi Công','Công Nghiệp 2','Cảng Sông'];
  zones text[] := ARRAY['RM','C1','R2','O1','S1','RM','C1','E1','R2','RM'];
BEGIN
  IF EXISTS (SELECT 1 FROM districts WHERE code='D06') THEN RETURN; END IF;
  SELECT id INTO cid FROM cities WHERE code='NVC';
  INSERT INTO districts(city_id,code,name,character) VALUES (cid,'D06','Nam Sông','Làng quê, ruộng lúa, khu đô thị đang xây và khu công nghiệp') RETURNING id INTO did;
  FOR w IN 1..4 LOOP
    x0 := (w-1)*600; seq := 0; no := ARRAY[0,0]; st := '{}';
    INSERT INTO wards(district_id,code,name,bounds,look) VALUES (did,'D06-W0'||w,wn[w],box(point(x0,1090),point(x0+560,1570)),looks[w]) RETURNING id INTO wid;
    FOR s IN 1..2 LOOP
      INSERT INTO streets(ward_id,code,name,centerline,width_m) VALUES (wid,'S'||lpad((32+(w-1)*2+s)::text,3,'0'),sn[(w-1)*2+s],lseg(point(x0,995+s*230),point(x0+560,995+s*230)),14) RETURNING id INTO pid; st := st || pid;
    END LOOP;
    IF w <> 2 THEN
      FOR s IN 1..2 LOOP FOR side IN 0..1 LOOP
        x := x0 + 5; n := 0;
        LOOP
          n := n + 1; place := NULL; kind := 'plot'; zone := 'I1';
          IF w = 1 THEN
            width := 26 + ((n*7+s*3+side*5) % 4) * 3; depth := 38 + ((n*5+s+side) % 3) * 4; kind := 'home'; zone := 'R1';
            IF s = 1 AND side = 0 THEN
              IF n = 6 THEN width := 38; depth := 30; kind := 'cafe'; place := 'Quán nước Đầu Làng'; ELSIF n = 7 THEN width := 38; depth := 30; kind := 'shop'; place := 'Chợ quê Nam Sông'; ELSIF n = 9 THEN width := 62; depth := 50; kind := 'park'; place := 'Sân đình Nam Sông'; END IF;
            ELSIF s = 2 AND side = 1 AND n = 8 THEN width := 62; depth := 54; kind := 'school'; place := 'Trường Tiểu học Nam Sông'; END IF;
            IF kind IN ('cafe','shop') THEN zone := 'C1'; ELSIF place IS NOT NULL THEN zone := 'P1'; END IF;
          ELSIF w = 3 THEN
            -- Small plots along the last side, which a newcomer can pay; a third of the others is built already.
            IF s = 2 AND side = 0 THEN width := 20 + (n*7 % 3) * 2; depth := 32; zone := (ARRAY['S1','C1','R1'])[1 + n % 3];
            ELSE width := 34 + ((n*7+s*5+side*3) % 5) * 4; depth := 46 + ((n*3+side*7) % 3) * 6; zone := zones[1 + (n*3+s*2+side*5) % 10]; IF n % 3 = 1 THEN kind := 'lot'; zone := (ARRAY['C1','R2'])[1 + (n+s+side) % 2]; END IF; END IF;
            IF s = 1 AND side = 0 AND n = 5 THEN width := 70; depth := 60; kind := 'park'; zone := 'P1'; place := 'Công viên Tương Lai'; END IF;
          ELSE
            width := 62 + ((n*5+s*3+side*2) % 4) * 8; depth := 62 + ((n*3+s) % 3) * 4; kind := CASE WHEN (n+s+side) % 4 = 0 THEN 'plot' ELSE 'lot' END;
            IF s = 1 AND side = 1 AND n = 3 THEN width := 150; depth := 106; kind := 'yard'; zone := 'P1'; place := 'Cảng sông Nova'; ELSIF s = 2 AND side = 0 AND n = 4 THEN width := 110; depth := 90; kind := 'yard'; zone := 'P1'; place := 'Bãi container Nam Sông';
            ELSIF s = 2 AND side = 1 AND n = 2 THEN kind := 'utility'; zone := 'P1'; place := 'Nhà máy nước Nam Sông'; END IF;
          END IF;
          EXIT WHEN x + width > x0 + 556;
          z := 995 + s*230; b := CASE side WHEN 0 THEN box(point(x,z+16),point(x+width,z+16+depth)) ELSE box(point(x,z-16-depth),point(x+width,z-16)) END; seq := seq + 1; no[s] := greatest(no[s], n*2-1+side);
          pid := pg_temp.plot(st[s], format('NVC-D06-W0%s-%s',w,lpad(seq::text,6,'0')), n*2-1+side, kind, place, zone, b, CASE WHEN zone = 'P1' THEN 200 WHEN w = 1 THEN 90 WHEN w = 4 THEN 60 WHEN width < 26 THEN 110 ELSE 90 END, zone <> 'P1' AND kind IN ('plot','lot'));
          IF kind = 'home' THEN INSERT INTO starter_plots(parcel_id,setting,terrain,is_resident) VALUES (pid,'suburb','Làng ven sông, vườn rộng',true); END IF;
          x := x + width + CASE w WHEN 1 THEN 4 ELSE 5 END;
        END LOOP;
      END LOOP; END LOOP;
    END IF;
    -- Rice. In the village it lies behind the houses, in the next ward it fills everything but the banks of the stream.
    IF w = 1 THEN
      FOR i IN 0..3 LOOP FOR n IN 0..1 LOOP
        x := x0 + 12 + i*135; b := CASE n WHEN 0 THEN box(point(x,1300),point(x+129,1376)) ELSE box(point(x,1526),point(x+129,1566)) END; s := n + 1; seq := seq + 1; no[s] := no[s] + 1;
        PERFORM pg_temp.plot(st[s], format('NVC-D06-W0%s-%s',w,lpad(seq::text,6,'0')), no[s], 'farm', NULL, 'A1', b, 40, false);
      END LOOP; END LOOP;
    ELSIF w = 2 THEN
      FOR i IN 0..5 LOOP FOR n IN 0..6 LOOP
        x := x0 + (ARRAY[6,86,166,316,396,476])[i+1]; z := (ARRAY[1096,1154,1241,1300,1359,1471,1522])[n+1]; depth := (ARRAY[54,55,55,55,80,47,44])[n+1]; s := CASE WHEN n < 4 THEN 1 ELSE 2 END; seq := seq + 1; no[s] := no[s] + 1;
        PERFORM pg_temp.plot(st[s], format('NVC-D06-W0%s-%s',w,lpad(seq::text,6,'0')), no[s], 'farm', NULL, 'A1', box(point(x,z),point(x+76,z+depth)), 40, false);
      END LOOP; END LOOP;
    END IF;
  END LOOP;
END $$;
