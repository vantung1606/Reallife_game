-- NOVA CITY cadastre: 4 districts x 2 wards x 2 streets x 20 lots = 320 parcels, a fixed supply. Runs once.
DO $$
DECLARE cid uuid; did uuid; wid uuid; sid uuid; lid uuid; pid uuid; oid uuid;
  d int; w int; s int; n int; side int; idx int; x0 float8; z0 float8; zs float8; x float8; width float8; depth float8; b box; seq int;
  zone text; price bigint; pname text; pkind text;
  dn text[] := ARRAY['Trung Tâm','Ven Sông','Công Nghệ','Đồng Xanh'];
  dc text[] := ARRAY['Cao tầng, thương mại, hành chính','Nhà ở thấp tầng và cà phê ven sông','Chung cư, văn phòng, công nghiệp sạch','Nông nghiệp và ngoại ô'];
  wn text[] := ARRAY['Quảng Trường','Chợ Lớn Mới','Bến Thuyền','Hoa Giấy','Sáng Tạo','Cảng Khô','Lúa Vàng','Đồi Gió'];
  sn text[] := ARRAY['Đại lộ Nova','Lê Minh Quang','Thương Mại','Phố Đèn Lồng','Bờ Kè','Hải Âu','Hoa Giấy','Bằng Lăng','Kỹ Sư','Đổi Mới','Công Nghiệp 1','Kho Vận','Lúa Vàng','Kênh Đào','Đồi Gió','Thông Reo'];
  zn text[] := ARRAY['C1','C1','R1','R1','R2','I1','A1','R1'];
BEGIN
  IF EXISTS (SELECT 1 FROM cities WHERE code='NVC') THEN RETURN; END IF;
  INSERT INTO cities(code,name) VALUES ('NVC','NOVA CITY') RETURNING id INTO cid;
  FOR d IN 1..4 LOOP
    INSERT INTO districts(city_id,code,name,character) VALUES (cid,'D'||lpad(d::text,2,'0'),dn[d],dc[d]) RETURNING id INTO did;
    FOR w IN 1..2 LOOP
      idx := (d-1)*2+w; x0 := ((d-1)%2)*1200 + (w-1)*600; z0 := ((d-1)/2)*500; seq := 0;
      INSERT INTO wards(district_id,code,name,bounds) VALUES (did,'D'||lpad(d::text,2,'0')||'-W'||lpad(w::text,2,'0'),wn[idx],box(point(x0,z0),point(x0+560,z0+460))) RETURNING id INTO wid;
      FOR s IN 1..2 LOOP
        zs := z0 + CASE s WHEN 1 THEN 115 ELSE 345 END;
        INSERT INTO streets(ward_id,code,name,centerline,width_m) VALUES (wid,'S'||lpad(((idx-1)*2+s)::text,3,'0'),sn[(idx-1)*2+s],lseg(point(x0,zs),point(x0+560,zs)),CASE WHEN d=1 THEN 24 ELSE 14 END) RETURNING id INTO sid;
        FOR side IN 0..1 LOOP
          x := x0 + 5;
          FOR n IN 1..10 LOOP
            seq := seq + 1;
            width := 34 + ((n*7 + s*5 + side*3 + idx*2) % 5) * 4;           -- 34..50 m, varied frontage
            depth := 40 + ((n*3 + side*7 + idx) % 4) * 10;                  -- 40..70 m
            b := CASE side WHEN 0 THEN box(point(x,zs+16),point(x+width,zs+16+depth)) ELSE box(point(x,zs-16-depth),point(x+width,zs-16)) END;
            zone := zn[idx]; pname := NULL; pkind := 'lot';
            SELECT v.name, v.kind INTO pname, pkind FROM (VALUES
              (1,1,0,1,'Tòa thị chính NOVA','city_hall'),(1,1,0,2,'Tòa án thành phố','court'),(1,1,0,3,'Văn phòng Đăng ký Đất đai','land_registry'),
              (1,1,1,1,'Công an Trung tâm','police'),(1,1,1,2,'Bệnh viện Đa khoa NOVA','hospital'),(1,2,0,1,'Trạm Cứu hỏa số 1','fire_station'),
              (1,2,1,1,'Ngân hàng REALM','bank'),(1,2,1,2,'Bưu điện Trung tâm','post_office'),(2,1,0,1,'Trung tâm Thương mại Nova Mall','mall'),
              (2,1,1,1,'Bến xe Trung tâm','bus_station'),(3,1,0,1,'Công viên Ven Sông','park'),(4,1,0,1,'Trường học Hoa Giấy','school'),
              (5,1,0,1,'Bãi đỗ xe Sáng Tạo','parking'),(6,1,0,1,'Nhà máy Điện nước','utility'),(8,2,0,1,'Căn cứ Quân sự Đồi Gió','military')
            ) v(i,st,sd,nn,name,kind) WHERE v.i=idx AND v.st=s AND v.sd=side AND v.nn=n;
            IF pname IS NOT NULL THEN zone := 'P1'; ELSE pkind := 'lot'; END IF;
            price := (area(b) * CASE zone WHEN 'C1' THEN 900 WHEN 'R2' THEN 400 WHEN 'I1' THEN 250 WHEN 'A1' THEN 60 WHEN 'P1' THEN 900 ELSE 150 END)::bigint;
            INSERT INTO locations(street_id,house_number,place_name,kind,position) VALUES (sid,(n*2-1+side)::text,pname,pkind,center(b)) RETURNING id INTO lid;
            INSERT INTO land_parcels(parcel_code,location_id,bounds,area_m2,zoning_code,reference_price)
              VALUES (format('NVC-D%s-W%s-%s',lpad(d::text,2,'0'),lpad(w::text,2,'0'),lpad(seq::text,6,'0')),lid,b,area(b)::numeric,zone,price) RETURNING id INTO pid;
            INSERT INTO parcel_ownership(parcel_id,owner_type) VALUES (pid,'government') RETURNING id INTO oid;
            INSERT INTO property_certificates(ownership_id) VALUES (oid);
            IF zone <> 'P1' THEN INSERT INTO property_listings(parcel_id,ownership_id,price) VALUES (pid,oid,price); END IF;
            x := x + width + 5;
          END LOOP;
        END LOOP;
      END LOOP;
    END LOOP;
  END LOOP;
END $$;
