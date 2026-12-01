PRAGMA foreign_keys = ON;
CREATE TABLE material (
  name TEXT PRIMARY KEY,
  color TEXT NOT NULL
);
INSERT INTO material VALUES ('黄杨木','#bc9355'),('樱桃木','#af7953'),('榉木','#bf946c'),('胡桃木','#91674e');
CREATE TABLE carving (
  slot INTEGER PRIMARY KEY CHECK (slot BETWEEN 0 AND 11),
  slug TEXT NOT NULL UNIQUE,
  branch TEXT NOT NULL UNIQUE,
  animal TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  material TEXT NOT NULL REFERENCES material(name),
  span_mm INTEGER NOT NULL CHECK (span_mm > 0),
  description TEXT NOT NULL
);
INSERT INTO carving VALUES
 (0,'rat','子','鼠','抱栗灵鼠','黄杨木',76,'双爪拢住一颗栗子，尾尖回卷至后足。转到侧面，可以看见圆耳与尖吻的起伏。'),
 (1,'ox','丑','牛','望月卧牛','胡桃木',92,'卧牛收蹄伏地，两角向外回弯。宽阔的肩背与抬起的牛首连成一道缓坡。'),
 (2,'tiger','寅','虎','伏虎蓄势','榉木',90,'前爪低伏，长尾从身侧卷回。额纹与侧身的虎斑由浅凹刻线表现。'),
 (3,'rabbit','卯','兔','双耳玉兔','黄杨木',75,'一耳竖立，一耳后掠，凹下的耳窝映出深浅。长后足贴着身体，团尾收在背后。'),
 (4,'dragon','辰','龙','盘云团龙','樱桃木',92,'龙身盘起托住昂首，双叉角、卷云鬃与回曲的龙须围合成紧凑的轮廓。'),
 (5,'snake','巳','蛇','回环灵蛇','黄杨木',78,'蛇身盘成双层，昂起的颈部从线圈中探出。沿背脊可见斜向的鳞纹。'),
 (6,'horse','午','马','扬鬃走马','樱桃木',90,'前蹄微提，长颈向前舒展。鬃毛与尾束随步势垂下，保留侧面清晰的马形。'),
 (7,'goat','未','羊','盘角山羊','榉木',82,'一对厚实的盘角沿双颊回卷。角上的生长纹与身侧的卷毛形成两种刀纹。'),
 (8,'monkey','申','猴','捧桃灵猴','樱桃木',78,'灵猴坐姿捧桃，两臂贴着果身围合。圆耳、桃尖与蜷在髋旁的长尾彼此呼应。'),
 (9,'rooster','酉','鸡','昂首晨鸡','黄杨木',85,'鸡冠昂起，羽翼收在两侧。层叠的弧形尾羽向后舒展，分趾落在下方。'),
 (10,'dog','戌','狗','守望灵犬','榉木',83,'双耳前倾，长吻微抬。端坐的前肢与后腿承接躯干，镰形尾巴回卷到身侧。'),
 (11,'pig','亥','猪','垂耳福猪','胡桃木',80,'圆腹接着短蹄，宽耳垂在低头的鼻盘两侧。转到背后，可以看见蜷起的小尾巴。');
CREATE TABLE model_file (
  slug TEXT PRIMARY KEY REFERENCES carving(slug),
  length_mm REAL NOT NULL, width_mm REAL NOT NULL, height_mm REAL NOT NULL,
  model_path TEXT NOT NULL UNIQUE, cover_path TEXT NOT NULL UNIQUE
);
