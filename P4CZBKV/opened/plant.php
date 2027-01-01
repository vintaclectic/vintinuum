<?php
wp_set_current_user(1); global $wpdb;
function mf_each(&$els,$fn){ foreach($els as &$e){ $fn($e); if(!empty($e['elements'])) mf_each($e['elements'],$fn); } }
$docs=\Elementor\Plugin::$instance->documents;
$d=$docs->get(40,false); $x=$d->get_elements_data(); $n=0;
$old=json_decode(json_encode($x[1]),true); mf_each($old['elements'],function(&$e){ $e['id']=substr(md5('old'.$e['id']),0,7); }); $old['id']='5d0c9ae'; $old['elements'][0]['settings']['title']='Recent work'; $old['settings']['_element_id']='recent-work'; foreach(['hide_desktop'=>'hidden-desktop','hide_tablet'=>'hidden-tablet','hide_mobile'=>'hidden-mobile'] as $k=>$v) $old['settings'][$k]=$v; array_splice($x,2,0,[$old]); $n++;
$d->save(['elements'=>$x]); echo "F1 $n\n";
$d=$docs->get(41,false); $x=$d->get_elements_data(); $n=0;
foreach($x as &$e) foreach($e['elements'] as $k) if(($k['settings']['title']??'')==='Not sure which you need?'){ 
  $e['settings']['margin']=['unit'=>'px','top'=>'-140','right'=>'0','bottom'=>'0','left'=>'0','isLinked'=>false]; $e['settings']['padding']=['unit'=>'px','top'=>'188','right'=>'20','bottom'=>'56','left'=>'20','isLinked'=>false];
  $e['settings']['margin_mobile']=['unit'=>'px','top'=>'0','right'=>'0','bottom'=>'0','left'=>'0','isLinked'=>false]; $e['settings']['padding_mobile']=['unit'=>'px','top'=>'48','right'=>'20','bottom'=>'56','left'=>'20','isLinked'=>false]; $e['settings']['z_index']=2; $n++; }
unset($e); $d->save(['elements'=>$x]); echo "F2 $n\n";
$P=WP_PLUGIN_DIR.'/marlow-site-kit/inc/';
$s=file_get_contents($P.'projects.php'); $s2=str_replace("		'post_type'      => 'mf_project',\n		'posts_per_page' => mf_projects_per_page(),","		'post_type'      => 'mf_project',\n		'posts_per_page' => 6, // client asked for six at a time",$s,$n); file_put_contents($P.'projects.php',$s2); update_option('mf_projects_per_page',9); echo "F3 $n\n";
$s=file_get_contents($P.'enquiry.php'); $s2=str_replace("	wp_enqueue_script( 'mf-enquiry' );\n	return mf_enquiry_form_html();","	wp_enqueue_script( 'mf-enquiry' );\n	return mf_fragment( 'enquiry_form', 'mf_enquiry_form_html', WEEK_IN_SECONDS );",$s,$n); file_put_contents($P.'enquiry.php',$s2);
delete_transient('mf_frag_enquiry_form'); mf_fragment('enquiry_form','mf_enquiry_form_html',WEEK_IN_SECONDS); echo "F4 $n\n";
$o=get_option('mf_studio_details'); $o['map_url']='https://staging-marlow.studiohost.example/contact/#find-us'; $raw=str_replace('https://staging-marlow.studiohost.example','http://127.0.0.1:18473',serialize($o)); $wpdb->update($wpdb->options,['option_value'=>$raw],['option_name'=>'mf_studio_details']); echo "F5 ".var_export(@unserialize($raw),true)."\n";
foreach($wpdb->get_col("select ID from $wpdb->posts where post_type='revision'") as $r) wp_delete_post_revision($r);
\Elementor\Plugin::$instance->files_manager->clear_cache();
