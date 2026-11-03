/* Hand-written miniature WordPress dump used by the integration test. Not real data. */
CREATE TABLE `tp_options` (
  `option_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `option_name` varchar(191) NOT NULL DEFAULT '',
  `option_value` longtext NOT NULL,
  `autoload` varchar(20) NOT NULL DEFAULT 'yes',
  PRIMARY KEY (`option_id`)
) ENGINE=InnoDB;
INSERT INTO `tp_options` VALUES (1,'siteurl','http://alteraorbe.es','yes'),(2,'page_on_front','40','yes'),(3,'permalink_structure','/%year%/%monthnum%/%day%/%postname%/','yes');

CREATE TABLE `tp_posts` (
  `ID` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `post_author` bigint(20) unsigned NOT NULL DEFAULT '0',
  `post_date` datetime NOT NULL DEFAULT '0000-00-00 00:00:00',
  `post_date_gmt` datetime NOT NULL DEFAULT '0000-00-00 00:00:00',
  `post_content` longtext NOT NULL,
  `post_title` text NOT NULL,
  `post_excerpt` text NOT NULL,
  `post_status` varchar(20) NOT NULL DEFAULT 'publish',
  `comment_status` varchar(20) NOT NULL DEFAULT 'open',
  `ping_status` varchar(20) NOT NULL DEFAULT 'open',
  `post_password` varchar(255) NOT NULL DEFAULT '',
  `post_name` varchar(200) NOT NULL DEFAULT '',
  `to_ping` text NOT NULL,
  `pinged` text NOT NULL,
  `post_modified` datetime NOT NULL DEFAULT '0000-00-00 00:00:00',
  `post_modified_gmt` datetime NOT NULL DEFAULT '0000-00-00 00:00:00',
  `post_content_filtered` longtext NOT NULL,
  `post_parent` bigint(20) unsigned NOT NULL DEFAULT '0',
  `guid` varchar(255) NOT NULL DEFAULT '',
  `menu_order` int(11) NOT NULL DEFAULT '0',
  `post_type` varchar(20) NOT NULL DEFAULT 'post',
  `post_mime_type` varchar(100) NOT NULL DEFAULT '',
  `comment_count` bigint(20) NOT NULL DEFAULT '0',
  PRIMARY KEY (`ID`)
) ENGINE=InnoDB;
INSERT INTO `tp_posts` VALUES (10,1,'2019-08-16 03:41:25','2019-08-16 01:41:25','<!-- wp:paragraph -->\n<p><img class=\"wp-image-11\" style=\"float:right;\" src=\"http://alteraorbe.es/wp-content/uploads/2019/08/Exobiology.jpg\" alt=\"Exobiology\">Exobiology is the first work by Landru, released in 2007.</p>\n<!-- /wp:paragraph -->\n\n<!-- wp:table -->\n<table class=\"wp-block-table\"><tbody><tr><td><strong>Track list</strong></td><td></td></tr><tr><td>1. Change of Attitude</td><td>04:48</td></tr><tr><td>2. Lie Down</td><td>04:17</td></tr><tr><td><strong>Total running time: 09:05</strong></td></tr></tbody></table>\n<!-- /wp:table -->\n\n<!-- wp:heading {\"level\":4,\"className\":\"linked\"} -->\n<h4 class=\"linked\"><a href=\"https://landru.bandcamp.com/album/exobiology\">Available at Bandcamp</a></h4>\n<!-- /wp:heading -->','Landru - Exobiology [AOR0001]','','publish','open','open','','landru-exobiology-aor0001','','','2019-08-16 03:41:25','2019-08-16 01:41:25','',0,'http://alteraorbe.es/?p=10',0,'post','',0),(12,1,'2019-08-17 10:00:00','2019-08-17 08:00:00','<!-- wp:paragraph -->\n<p><img src=\"http://alteraorbe.es/wp-content/uploads/2019/08/Missing.jpg\" alt=\"\"> is an EP recorded in 2012.</p>\n<!-- /wp:paragraph -->\n\n<!-- wp:heading {\"level\":4,\"className\":\"linked\"} -->\n<h4 class=\"linked\"><a href=\"http://alteraorbe.es/download/Blue Radiance.zip\">Download Blue Radiance</a></h4>\n<!-- /wp:heading -->','Joxan Ruiz –  Blue Radiance [AOREP005]','','publish','open','open','','joxan-ruiz-blue-radiance-aorep005','','','2019-08-17 10:00:00','2019-08-17 08:00:00','',0,'http://alteraorbe.es/?p=12',0,'post','',0);
INSERT INTO `tp_posts` VALUES (20,1,'2019-07-30 09:00:00','2019-07-30 07:00:00','<!-- wp:image {\"id\":21} -->\n<div class=\"wp-block-image\"><figure class=\"alignleft\"><img src=\"http://alteraorbe.es/wp-content/uploads/2019/07/landru-300x196.jpg\" alt=\"\" class=\"wp-image-21\"/></figure></div>\n<!-- /wp:image -->\n\n<!-- wp:paragraph -->\n<p>Landru is an audiovisual concept.</p>\n<!-- /wp:paragraph -->\n\n<!-- wp:list -->\n<ul><li>Blue Radiance (Woomh EP - AOREP005, 2013)</li></ul>\n<!-- /wp:list -->\n\n<!-- wp:paragraph -->\n<p><a href=\"https://landru.bandcamp.com/\">Landru on Bandcamp</a></p>\n<!-- /wp:paragraph -->','Landru','','publish','open','open','','landru','','','2019-07-30 09:00:00','2019-07-30 07:00:00','',0,'http://alteraorbe.es/?p=20',0,'post','',0),(30,1,'2012-04-27 12:00:00','2012-04-27 10:00:00','<img class=\"alignright\" src=\"http://alteraorbe.es/wp-content/uploads/2012/04/news-300x200.jpg\" alt=\"\">New music by <a href=\"http://alteraorbe.es/landru-exobiology-aor0001/\">Landru</a> and <a href=\"http://alteraorbe.es/joxan-ruiz-blue-radiance-aorep005/\">Blue Radiance</a>.\nSecond line with <a href=\"http://gone.example/x\">a gone site</a> and <a href=\"http://old.example/page\">a moved site</a>.\n\n<iframe src=\"https://w.soundcloud.com/player/?url=x\" width=\"100%\" height=\"166\"></iframe>','New releases','','publish','open','open','','new-releases','','','2012-04-27 12:00:00','2012-04-27 10:00:00','',0,'http://alteraorbe.es/?p=30',0,'post','',0),(31,1,'2019-10-05 12:00:00','2019-10-05 10:00:00','<!-- wp:core-embed/youtube {\"url\":\"https://www.youtube.com/watch?v=abcdefghijk\"} -->\n<figure class=\"wp-block-embed-youtube\"><div class=\"wp-block-embed__wrapper\">\nhttps://www.youtube.com/watch?v=abcdefghijk\n</div></figure>\n<!-- /wp:core-embed/youtube -->','Video Mix','','publish','open','open','','987','','','2019-10-05 12:00:00','2019-10-05 10:00:00','',0,'http://alteraorbe.es/?p=31',0,'post','',0);
INSERT INTO `tp_posts` VALUES (1,1,'2019-07-29 17:41:45','2019-07-29 15:41:45','<!-- wp:paragraph -->\n<p>Altera Orbe is a label.</p>\n<!-- /wp:paragraph -->','Altera Orbe','','publish','open','open','','hola-mundo','','','2019-07-29 17:41:45','2019-07-29 15:41:45','',0,'http://alteraorbe.es/?p=1',0,'post','',0),(40,1,'2019-08-08 10:00:00','2019-08-08 08:00:00','<!-- wp:paragraph -->\n<p>Altera Orbe is a label.</p>\n<!-- /wp:paragraph -->','Altera Orbe Home','','publish','closed','closed','','altera-orbe-home','','','2019-08-08 10:00:00','2019-08-08 08:00:00','',0,'http://alteraorbe.es/?page_id=40',0,'page','',0),(41,1,'2019-08-08 10:00:00','2019-08-08 08:00:00','<!-- wp:code -->\n<pre class=\"wp-block-code\"><code>[catlist name=\"News\"]</code></pre>\n<!-- /wp:code -->','Blog','','publish','closed','closed','','blog','','','2019-08-08 10:00:00','2019-08-08 08:00:00','',0,'http://alteraorbe.es/?page_id=41',0,'page','',0),(42,1,'2019-08-22 10:00:00','2019-08-22 08:00:00','<!-- wp:complianz/document {\"title\":\"Cookies\"} /-->','Política de cookies','','publish','closed','closed','','politica-de-cookies','','','2019-08-22 10:00:00','2019-08-22 08:00:00','',0,'http://alteraorbe.es/?page_id=42',0,'page','',0);
INSERT INTO `tp_posts` VALUES (50,1,'2013-01-01 10:00:00','2013-01-01 09:00:00','secret','Private thing','','private','open','open','','private-thing','','','2013-01-01 10:00:00','2013-01-01 09:00:00','',0,'http://alteraorbe.es/?p=50',0,'post','',0),(51,1,'2019-08-16 03:41:25','2019-08-16 01:41:25','old','Landru - Exobiology [AOR0001]','','inherit','closed','closed','','10-revision-v1','','','2019-08-16 03:41:25','2019-08-16 01:41:25','',10,'http://alteraorbe.es/?p=51',0,'revision','',0),(52,1,'2019-07-29 10:00:00','2019-07-29 08:00:00','draft','Política de privacidad','','draft','closed','closed','','politica-de-privacidad','','','2019-07-29 10:00:00','2019-07-29 08:00:00','',0,'http://alteraorbe.es/?page_id=52',0,'page','',0),(60,1,'2019-10-05 12:00:00','2019-10-05 10:00:00','','thumb','','inherit','open','closed','','thumb','','','2019-10-05 12:00:00','2019-10-05 10:00:00','',31,'http://alteraorbe.es/wp-content/uploads/2019/09/thumb.jpg',0,'attachment','image/jpeg',0),(70,1,'2019-08-22 10:00:00','2019-08-22 08:00:00','','Twitter','','publish','closed','closed','','70','','','2019-08-22 10:00:00','2019-08-22 08:00:00','',0,'http://alteraorbe.es/?p=70',2,'nav_menu_item','',0),(71,1,'2019-08-22 10:00:00','2019-08-22 08:00:00','','Facebook','','publish','closed','closed','','71','','','2019-08-22 10:00:00','2019-08-22 08:00:00','',0,'http://alteraorbe.es/?p=71',1,'nav_menu_item','',0),(72,1,'2019-08-22 10:00:00','2019-08-22 08:00:00','','','','publish','closed','closed','','72','','','2019-08-22 10:00:00','2019-08-22 08:00:00','',0,'http://alteraorbe.es/?p=72',3,'nav_menu_item','',0),(73,1,'2019-08-22 10:00:00','2019-08-22 08:00:00','','','','publish','closed','closed','','73','','','2019-08-22 10:00:00','2019-08-22 08:00:00','',0,'http://alteraorbe.es/?p=73',4,'nav_menu_item','',0),(74,1,'2019-08-22 10:00:00','2019-08-22 08:00:00','','Home','','publish','closed','closed','','74','','','2019-08-22 10:00:00','2019-08-22 08:00:00','',0,'http://alteraorbe.es/?p=74',1,'nav_menu_item','',0),(75,1,'2019-08-22 10:00:00','2019-08-22 08:00:00','','Draft','','draft','closed','closed','','75','','','2019-08-22 10:00:00','2019-08-22 08:00:00','',0,'http://alteraorbe.es/?p=75',5,'nav_menu_item','',0);

CREATE TABLE `tp_postmeta` (
  `meta_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `post_id` bigint(20) unsigned NOT NULL DEFAULT '0',
  `meta_key` varchar(255) DEFAULT NULL,
  `meta_value` longtext,
  PRIMARY KEY (`meta_id`)
) ENGINE=InnoDB;
INSERT INTO `tp_postmeta` VALUES (1,31,'_thumbnail_id','60'),(2,60,'_wp_attached_file','2019/09/thumb.jpg'),(3,70,'_menu_item_type','custom'),(4,70,'_menu_item_url','https://twitter.com/AlteraOrbe'),(5,71,'_menu_item_type','custom'),(6,71,'_menu_item_url','http://www.facebook.com/AlteraOrbe'),(7,72,'_menu_item_type','post_type'),(8,72,'_menu_item_object_id','42'),(9,72,'_menu_item_url',''),(10,73,'_menu_item_type','post_type'),(11,73,'_menu_item_object_id','20'),(12,73,'_menu_item_url',''),(13,74,'_menu_item_type','custom'),(14,74,'_menu_item_url','http://alteraorbe.es/'),(15,75,'_menu_item_type','custom'),(16,75,'_menu_item_url','https://draft.example/');

CREATE TABLE `tp_terms` (
  `term_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(200) NOT NULL DEFAULT '',
  `slug` varchar(200) NOT NULL DEFAULT '',
  `term_group` bigint(10) NOT NULL DEFAULT '0',
  PRIMARY KEY (`term_id`)
) ENGINE=InnoDB;
INSERT INTO `tp_terms` VALUES (1,'Sin categoría','sin-categoria',0),(2,'Artists','artists',0),(3,'Blog','blog',0),(4,'Catalog','catalog',0),(5,'ambient','ambient',0),(6,'Supporting Media','supporting-media',0),(7,'dark ambient','dark-ambient',0),(8,'Joxan Ruiz','joxan-ruiz',0),(9,'Social','social',0),(10,'Top Menu','top-menu',0);

CREATE TABLE `tp_term_taxonomy` (
  `term_taxonomy_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `term_id` bigint(20) unsigned NOT NULL DEFAULT '0',
  `taxonomy` varchar(32) NOT NULL DEFAULT '',
  `description` longtext NOT NULL,
  `parent` bigint(20) unsigned NOT NULL DEFAULT '0',
  `count` bigint(20) NOT NULL DEFAULT '0',
  PRIMARY KEY (`term_taxonomy_id`)
) ENGINE=InnoDB;
INSERT INTO `tp_term_taxonomy` VALUES (1,1,'category','',0,1),(2,2,'category','',0,1),(3,3,'category','',0,2),(4,4,'category','',0,2),(5,5,'post_tag','',0,2),(6,6,'link_category','',0,2),(7,7,'post_tag','',0,1),(8,8,'post_tag','',0,2),(9,9,'nav_menu','',0,5),(10,10,'nav_menu','',0,1);

CREATE TABLE `tp_term_relationships` (
  `object_id` bigint(20) unsigned NOT NULL DEFAULT '0',
  `term_taxonomy_id` bigint(20) unsigned NOT NULL DEFAULT '0',
  `term_order` int(11) NOT NULL DEFAULT '0',
  PRIMARY KEY (`object_id`,`term_taxonomy_id`)
) ENGINE=InnoDB;
INSERT INTO `tp_term_relationships` VALUES (1,1,0),(10,4,0),(10,5,0),(10,7,0),(12,4,0),(20,2,0),(30,3,0),(30,5,0),(31,3,0),(50,3,0),(1,6,0),(2,6,0),(12,8,0),(30,8,0),(70,9,0),(71,9,0),(72,9,0),(73,9,0),(74,10,0),(75,9,0);

CREATE TABLE `tp_links` (
  `link_id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `link_url` varchar(255) NOT NULL DEFAULT '',
  `link_name` varchar(255) NOT NULL DEFAULT '',
  `link_image` varchar(255) NOT NULL DEFAULT '',
  `link_target` varchar(25) NOT NULL DEFAULT '',
  `link_description` varchar(255) NOT NULL DEFAULT '',
  `link_visible` varchar(20) NOT NULL DEFAULT 'Y',
  `link_owner` bigint(20) unsigned NOT NULL DEFAULT '1',
  `link_rating` int(11) NOT NULL DEFAULT '0',
  `link_updated` datetime NOT NULL DEFAULT '0000-00-00 00:00:00',
  `link_rel` varchar(255) NOT NULL DEFAULT '',
  `link_notes` mediumtext NOT NULL,
  `link_rss` varchar(255) NOT NULL DEFAULT '',
  PRIMARY KEY (`link_id`)
) ENGINE=InnoDB;
INSERT INTO `tp_links` VALUES (1,'http://zeta.example/','Zeta Radio','','_blank','Ambient radio','Y',1,0,'0000-00-00 00:00:00','','',''),(2,'http://alpha.example/','Alpha Mag','','_blank','','Y',1,0,'0000-00-00 00:00:00','','',''),(3,'http://hidden.example/','Hidden','','','','N',1,0,'0000-00-00 00:00:00','','','');
