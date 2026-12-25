-- Newcomers start with little: about five days of meals, so the first wage matters.
INSERT INTO system_configs VALUES ('newcomer_grant_cents','60000','Tiền khởi đầu của người mới, cấp một lần cho mỗi tài khoản') ON CONFLICT DO NOTHING;
INSERT INTO household_items(code,name,description,reference_price) VALUES
('singlebed','Giường đơn','Giường gỗ một người, nệm mút. Ngủ để hồi thể lực.',18000),('table','Bàn tròn nhỏ','Bàn gỗ chân sắt cho hai người.',7000),
('chair','Ghế tựa','Ghế khung sắt bọc vải. Có thể ngồi.',4500),('kitchen','Bếp nhỏ','Tủ bếp có bồn rửa và bếp điện hai lò.',42000),
('fridge','Tủ lạnh','Tủ lạnh hai ngăn, vỏ thép.',38000),('wardrobe','Tủ quần áo','Tủ gỗ hai cánh. Mở để thay đồ.',22000),
('toilet','Bồn cầu','Bồn cầu sứ hai khối.',12000),('basin','Chậu rửa mặt','Chậu sứ có gương.',9500),('shower','Phòng tắm đứng','Vách kính, vòi sen.',26000),
('floorlamp','Đèn cây','Đèn đứng chụp vải, ánh sáng ấm.',5500),('rug','Thảm dệt','Thảm hoa văn cho phòng khách.',8000),('plant','Cây trong nhà','Cây lá to trong chậu gốm.',3500)
ON CONFLICT DO NOTHING;

-- District 5: 4 wards north of the centre with small plots, corner shops, parks and a lake. Runs once.
DO $$
DECLARE cid uuid; did uuid; wid uuid; sid uuid; lid uuid; pid uuid; oid uuid; w int; s int; side int; n int; seq int;
  x0 float8; x float8; zs float8; off float8; width float8; depth float8; b box; setting text; unit int; resident boolean; price bigint;
  wn text[] := ARRAY['Cổng Bắc','Xóm Thợ','Hồ Sen','Đồi Thông'];
  -- Per ward: main street, lane, lane, main street.
  sn text[] := ARRAY['Cổng Bắc','Ngõ Trầu Không','Ngõ Hoa Sữa','Phố Mới Nova','Thợ Mộc','Ngõ Lò Rèn','Ngõ Hàng Than','Thợ Dệt','Hồ Sen','Ngõ Lá Sen','Ngõ Gương Sen','Ven Hồ','Rừng Thông','Ngõ Nắng Sớm','Ngõ Đất Đỏ','Khởi Nghiệp'];
  zo float8[] := ARRAY[115, 195, 265, 345];
  terrains jsonb := '{"central":"Bằng phẳng, sát trung tâm","working":"Bằng phẳng, gần khu xưởng và chợ","lakeside":"Bằng phẳng, gần hồ và công viên","suburb":"Đất rộng, nhiều cây","growth":"Khu mới mở, còn nhiều đất trống"}';
BEGIN
  IF EXISTS (SELECT 1 FROM districts WHERE code='D05') THEN RETURN; END IF;
  SELECT id INTO cid FROM cities WHERE code='NVC';
  INSERT INTO districts(city_id,code,name,character) VALUES (cid,'D05','Bắc Nova','Nhà nhỏ cho người mới lập nghiệp, hàng quán đầu ngõ') RETURNING id INTO did;
  FOR w IN 1..4 LOOP
    x0 := (w-1)*600; seq := 0;
    INSERT INTO wards(district_id,code,name,bounds) VALUES (did,'D05-W0'||w,wn[w],box(point(x0,-460),point(x0+560,-40))) RETURNING id INTO wid;
    FOR s IN 1..4 LOOP
      zs := -460 + zo[s]; off := CASE WHEN s IN (1,4) THEN 16 ELSE 7 END;
      INSERT INTO streets(ward_id,code,name,centerline,width_m) VALUES (wid,'S'||lpad((16+(w-1)*4+s)::text,3,'0'),sn[(w-1)*4+s],lseg(point(x0,zs),point(x0+560,zs)),CASE WHEN s IN (1,4) THEN 14 ELSE 7 END) RETURNING id INTO sid;
      setting := CASE w WHEN 1 THEN 'central' WHEN 2 THEN 'working' WHEN 3 THEN 'lakeside' ELSE CASE WHEN s < 3 THEN 'suburb' ELSE 'growth' END END;
      -- Better places cost more per square metre and get smaller plots, so every newcomer starts with a similar value.
      unit := CASE setting WHEN 'central' THEN 260 WHEN 'working' THEN 200 WHEN 'lakeside' THEN 205 WHEN 'suburb' THEN 135 ELSE 145 END;
      FOR side IN 0..1 LOOP
        CONTINUE WHEN s = 1 AND side = 1;                                    -- the city's edge stays green
        x := x0 + 5; n := 0;
        LOOP
          n := n + 1; seq := seq + 1;
          width := CASE setting WHEN 'central' THEN 16 WHEN 'working' THEN 17 WHEN 'lakeside' THEN 18 WHEN 'suburb' THEN 22 ELSE 21 END + ((n*7+s*3+side*5+w) % 4);
          depth := CASE setting WHEN 'central' THEN 22 WHEN 'suburb' THEN 26 ELSE 24 END + ((n*5+s+side*2) % 2);
          -- The last main street has a café and a grocery in the middle of its park side.
          IF s = 4 AND side = 0 AND x >= x0 + 205 AND x < x0 + 290 THEN width := 38; depth := 30; END IF;
          EXIT WHEN x + width > x0 + 556;
          b := CASE side WHEN 0 THEN box(point(x,zs+off),point(x+width,zs+off+depth)) ELSE box(point(x,zs-off-depth),point(x+width,zs-off)) END;
          IF width = 38 THEN
            INSERT INTO locations(street_id,house_number,place_name,kind,position) VALUES (sid,(n*2-1+side)::text,
              CASE WHEN x < x0 + 240 THEN 'Cà phê ' ELSE 'Tạp hóa ' END || wn[w],CASE WHEN x < x0 + 240 THEN 'cafe' ELSE 'shop' END,center(b)) RETURNING id INTO lid;
            price := (area(b)*500)::bigint;
          ELSE
            INSERT INTO locations(street_id,house_number,kind,position) VALUES (sid,(n*2-1+side)::text,'home',center(b)) RETURNING id INTO lid;
            price := (area(b)*unit)::bigint;
          END IF;
          INSERT INTO land_parcels(parcel_code,location_id,bounds,area_m2,zoning_code,reference_price)
            VALUES (format('NVC-D05-W0%s-%s',w,lpad(seq::text,6,'0')),lid,b,area(b)::numeric,CASE WHEN width = 38 THEN 'C1' ELSE 'R1' END,price) RETURNING id INTO pid;
          INSERT INTO parcel_ownership(parcel_id,owner_type) VALUES (pid,'government') RETURNING id INTO oid;
          INSERT INTO property_certificates(ownership_id) VALUES (oid);
          IF width <> 38 THEN
            resident := (n*5+s*3+side*7+w) % 3 = 0;
            INSERT INTO starter_plots(parcel_id,setting,terrain,is_resident) VALUES (pid,setting,terrains->>setting,resident);
          END IF;
          x := x + width + 2;
        END LOOP;
        -- Parks behind the last main street; the third ward's holds the lake.
        IF s = 4 AND side = 0 THEN
          seq := seq + 1; b := CASE w WHEN 3 THEN box(point(x0+110,-64),point(x0+450,24)) ELSE box(point(x0+205,-64),point(x0+285,20)) END;
          INSERT INTO locations(street_id,house_number,place_name,kind,position) VALUES (sid,(n*2+1)::text,'Công viên '||wn[w],'park',center(b)) RETURNING id INTO lid;
          INSERT INTO land_parcels(parcel_code,location_id,bounds,area_m2,zoning_code,reference_price) VALUES (format('NVC-D05-W0%s-%s',w,lpad(seq::text,6,'0')),lid,b,area(b)::numeric,'P1',(area(b)*200)::bigint) RETURNING id INTO pid;
          INSERT INTO parcel_ownership(parcel_id,owner_type) VALUES (pid,'government') RETURNING id INTO oid;
          INSERT INTO property_certificates(ownership_id) VALUES (oid);
        END IF;
      END LOOP;
    END LOOP;
  END LOOP;
END $$;
