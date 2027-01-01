#!/bin/bash
# Rebuild the practice copy exactly as it was first built (the first one was lost with its temporary folder).
set -x
O=/home/vinta/vintinuum-data/p4czbkv; B=/tmp/p4; mkdir -p $B/{dl,bin,run/db,run/wpcache,build,tickets,out,snap,tools,log} /tmp/sealed /tmp/cxsql-oauth; cd $B/dl
curl -sSL -m 200 -o wp-cli.phar https://raw.githubusercontent.com/wp-cli/builds/gh-pages/phar/wp-cli.phar
echo "$(curl -sSL https://raw.githubusercontent.com/wp-cli/builds/gh-pages/phar/wp-cli.phar.sha512)  wp-cli.phar" | sha512sum -c || exit 1
curl -sSL -m 200 -o wordpress.tar.gz https://wordpress.org/latest.tar.gz; echo "$(curl -sS https://wordpress.org/latest.tar.gz.sha1)  wordpress.tar.gz" | sha1sum -c || exit 1
curl -sSL -m 200 -o php.tgz https://dl.static-php.dev/static-php-cli/bulk/php-8.3.32-cli-linux-x86_64.tar.gz; mkdir -p php && tar xzf php.tgz -C php && mv php/php $B/bin/php
curl -sSL -m 200 -o elementor.zip https://downloads.wordpress.org/plugin/elementor.latest-stable.zip; curl -sSL -m 100 -o hello.zip https://downloads.wordpress.org/theme/hello-elementor.latest-stable.zip
tar xzf wordpress.tar.gz -C $B && mv $B/wordpress $B/site; cd $B

cat > bin/env.sh <<E
export B=$B
export PATH=$B/bin:\$PATH
export SOCK=$B/run/db.sock
export WP_CLI_CACHE_DIR=$B/run/wpcache
export WP_CLI_PHP=$B/bin/php
E
cat > bin/wp <<E
#!/bin/sh
export WP_CLI_CACHE_DIR=$B/run/wpcache
exec $B/bin/php -d memory_limit=512M -d error_reporting=8191 $B/dl/wp-cli.phar --path=$B/site "\$@"
E
cat > bin/start-site.sh <<E
#!/bin/bash
# local practice site only: database on a unix socket, web on 127.0.0.1
cd $B
[ -S run/db.sock ] && mysqladmin --no-defaults --socket=$B/run/db.sock -uroot ping >/dev/null 2>&1 || setsid /usr/sbin/mariadbd --no-defaults --datadir=$B/run/db --socket=$B/run/db.sock --pid-file=$B/run/db.pid --skip-networking --innodb-buffer-pool-size=64M --performance-schema=off --max-connections=30 --log-error=$B/run/db.log </dev/null >/dev/null 2>&1 &
curl -s -o /dev/null -m 3 http://127.0.0.1:18473/readme.html || PHP_CLI_SERVER_WORKERS=4 setsid $B/bin/php -d memory_limit=256M -d opcache.enable_cli=1 -d opcache.revalidate_freq=0 -d error_log=$B/run/php.log -d display_errors=0 -S 127.0.0.1:18473 -t $B/site $B/bin/router.php </dev/null >$B/run/web.log 2>&1 &
sleep 4
E
cat > bin/router.php <<'E'
<?php // pretty permalinks for PHP's built-in server
$p = urldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH)); $r = $_SERVER['DOCUMENT_ROOT'];
if ($p !== '/' && file_exists($r.$p) && !is_dir($r.$p)) return false;
if (is_dir($r.$p) && $p !== '/' && file_exists(rtrim($r.$p,'/').'/index.php')) { if (substr($p,-1)!=='/') { header("Location: $p/"); return; } $_SERVER['SCRIPT_NAME']=$_SERVER['PHP_SELF']=$p.'index.php'; $_SERVER['SCRIPT_FILENAME']=$r.$p.'index.php'; chdir($r.$p); require $r.$p.'index.php'; return; }
$_SERVER['SCRIPT_NAME']=$_SERVER['PHP_SELF']='/index.php'; $_SERVER['SCRIPT_FILENAME']=$r.'/index.php'; chdir($r); require $r.'/index.php';
E
chmod +x bin/*
sed -i 's/--performance-schema=off/--innodb-log-file-size=16M --performance-schema=off/' bin/start-site.sh

timeout 200 /usr/bin/mariadb-install-db --no-defaults --datadir=$B/run/db --auth-root-authentication-method=normal --skip-test-db --innodb-log-file-size=16M >/tmp/idb.log 2>&1

$B/bin/start-site.sh; mysql --no-defaults -uroot --socket=$B/run/db.sock -e "create database wp character set utf8mb4; create user wp@localhost identified by 'practice-only'; grant all on wp.* to wp@localhost; select version()"; export PATH=$B/bin:$PATH
cd $B
wp config create --dbname=wp --dbuser=wp --dbpass=practice-only --dbhost="localhost:$B/run/db.sock" --extra-php <<'E'
define('WP_HTTP_BLOCK_EXTERNAL', true); define('AUTOMATIC_UPDATER_DISABLED', true); define('DISABLE_WP_CRON', true); define('WP_ENVIRONMENT_TYPE','local');
E
wp core install --url=http://127.0.0.1:18473 --title="Marlow & Finch Joinery" --admin_user=studio --admin_password=practice-only --admin_email=studio@example.test --skip-email
unzip -q dl/elementor.zip -d site/wp-content/plugins; unzip -q dl/hello.zip -d site/wp-content/themes
wp plugin activate elementor; wp theme activate hello-elementor; wp plugin list; wp theme list; curl -s -o /dev/null -w '%{http_code} %{time_total}\n' http://127.0.0.1:18473/

B=/tmp/p4; P=$B/site/wp-content/plugins/marlow-site-kit; T=$B/site/wp-content/themes/marlow; mkdir -p $P/{inc,assets} $T $B/build $B/site/wp-content/mu-plugins
cat > $B/site/wp-content/mu-plugins/no-mail.php <<'E'
<?php
/* Practice copy: outgoing mail is switched off. */
add_filter( 'pre_wp_mail', '__return_true' );
E
cat > $P/marlow-site-kit.php <<'E'
<?php
/**
 * Plugin Name: Marlow Site Kit
 * Description: Projects, enquiry form and studio details for marlowandfinch.
 * Version: 2.3.1
 */
defined( 'ABSPATH' ) || exit;
define( 'MF_KIT_DIR', plugin_dir_path( __FILE__ ) );
define( 'MF_KIT_URL', plugin_dir_url( __FILE__ ) );
define( 'MF_KIT_VERSION', '2.3.1' );
foreach ( array( 'fragments', 'projects', 'studio-details', 'enquiry' ) as $part ) {
	require_once MF_KIT_DIR . "inc/$part.php";
}
register_activation_hook( __FILE__, function () {
	mf_register_projects();
	flush_rewrite_rules();
} );
E
cat > $P/inc/fragments.php <<'E'
<?php
/**
 * Small HTML cache for blocks that are slow to build and the same for everyone.
 */
defined( 'ABSPATH' ) || exit;

function mf_fragment( $key, $build, $ttl = DAY_IN_SECONDS ) {
	$html = get_transient( 'mf_frag_' . $key );
	if ( false === $html ) {
		$html = call_user_func( $build );
		set_transient( 'mf_frag_' . $key, $html, $ttl );
	}
	return $html;
}

function mf_flush_fragments() {
	global $wpdb;
	$names = $wpdb->get_col( "SELECT option_name FROM {$wpdb->options} WHERE option_name LIKE '\_transient\_mf\_frag\_%'" );
	foreach ( $names as $name ) {
		delete_transient( substr( $name, strlen( '_transient_' ) ) );
	}
}
add_action( 'save_post_mf_project', 'mf_flush_fragments' );
add_action( 'update_option_mf_studio_details', 'mf_flush_fragments' );
E
cat > $P/inc/projects.php <<'E'
<?php
defined( 'ABSPATH' ) || exit;

function mf_register_projects() {
	register_post_type( 'mf_project', array(
		'labels'       => array( 'name' => 'Projects', 'singular_name' => 'Project' ),
		'public'       => true,
		'has_archive'  => 'projects',
		'rewrite'      => array( 'slug' => 'project', 'with_front' => false ),
		'menu_icon'    => 'dashicons-hammer',
		'supports'     => array( 'title', 'editor', 'thumbnail', 'excerpt', 'page-attributes' ),
		'show_in_rest' => true,
	) );
}
add_action( 'init', 'mf_register_projects' );

/** Projects shown on one archive page. */
function mf_projects_per_page() {
	return max( 1, (int) get_option( 'mf_projects_per_page', 9 ) );
}

/** Archive order and page size. */
function mf_projects_main_query( $q ) {
	if ( is_admin() || ! $q->is_main_query() || ! $q->is_post_type_archive( 'mf_project' ) ) {
		return;
	}
	$q->set( 'posts_per_page', mf_projects_per_page() );
	$q->set( 'orderby', array( 'menu_order' => 'ASC', 'date' => 'DESC' ) );
}
add_action( 'pre_get_posts', 'mf_projects_main_query' );

/** Query used by the projects grid template. */
function mf_projects_grid_query() {
	return new WP_Query( array(
		'post_type'      => 'mf_project',
		'posts_per_page' => mf_projects_per_page(),
		'paged'          => max( 1, (int) get_query_var( 'paged' ) ),
		'orderby'        => array( 'menu_order' => 'ASC', 'date' => 'DESC' ),
	) );
}

function mf_project_card( $post_id ) {
	return sprintf(
		'<article class="project-card"><a href="%1$s">%2$s<h3>%3$s</h3><p>%4$s</p></a></article>',
		esc_url( get_permalink( $post_id ) ),
		get_the_post_thumbnail( $post_id, 'medium_large' ),
		esc_html( get_the_title( $post_id ) ),
		esc_html( get_the_excerpt( $post_id ) )
	);
}

/** [mf_latest_projects count="3"] */
function mf_latest_projects_html() {
	$out = '<div class="project-grid">';
	foreach ( get_posts( array( 'post_type' => 'mf_project', 'numberposts' => 3, 'orderby' => 'menu_order', 'order' => 'ASC' ) ) as $p ) {
		$out .= mf_project_card( $p->ID );
	}
	return $out . '</div>';
}
add_shortcode( 'mf_latest_projects', function () {
	return mf_fragment( 'latest_projects', 'mf_latest_projects_html', DAY_IN_SECONDS );
} );
E
cat > $P/inc/studio-details.php <<'E'
<?php
/**
 * Address, phone and opening hours, edited once and used in the footer and on Contact.
 */
defined( 'ABSPATH' ) || exit;

function mf_studio_details() {
	$saved = get_option( 'mf_studio_details' );
	$saved = is_array( $saved ) ? $saved : array();
	return wp_parse_args( $saved, array( 'address' => '', 'phone' => '', 'email' => '', 'hours' => array(), 'map_url' => '', 'note' => '' ) );
}

function mf_studio_details_html() {
	$d = mf_studio_details();
	$out = '<div class="studio-details">';
	if ( $d['address'] ) {
		$out .= '<p class="sd-address">' . nl2br( esc_html( $d['address'] ) ) . '</p>';
	}
	if ( $d['phone'] ) {
		$out .= '<p class="sd-phone"><a href="tel:' . esc_attr( preg_replace( '/[^+\d]/', '', $d['phone'] ) ) . '">' . esc_html( $d['phone'] ) . '</a></p>';
	}
	if ( $d['email'] ) {
		$out .= '<p class="sd-email"><a href="mailto:' . esc_attr( $d['email'] ) . '">' . esc_html( $d['email'] ) . '</a></p>';
	}
	if ( $d['hours'] ) {
		$out .= '<dl class="sd-hours">';
		foreach ( $d['hours'] as $day => $time ) {
			$out .= '<div><dt>' . esc_html( $day ) . '</dt><dd>' . esc_html( $time ) . '</dd></div>';
		}
		$out .= '</dl>';
	}
	if ( $d['note'] ) {
		$out .= '<p class="sd-note">' . esc_html( $d['note'] ) . '</p>';
	}
	if ( $d['map_url'] ) {
		$out .= '<p class="sd-map"><a href="' . esc_url( $d['map_url'] ) . '">How to find the workshop</a></p>';
	}
	return $out . '</div>';
}
add_shortcode( 'mf_studio_details', 'mf_studio_details_html' );

add_action( 'admin_menu', function () {
	add_options_page( 'Studio details', 'Studio details', 'manage_options', 'mf-studio-details', 'mf_studio_details_screen' );
} );

function mf_studio_details_screen() {
	if ( isset( $_POST['mf_sd'] ) && check_admin_referer( 'mf_studio_details' ) && current_user_can( 'manage_options' ) ) {
		$in    = wp_unslash( $_POST['mf_sd'] );
		$hours = array();
		foreach ( explode( "\n", (string) $in['hours'] ) as $line ) {
			if ( strpos( $line, ':' ) ) {
				list( $day, $time ) = array_map( 'sanitize_text_field', explode( ':', $line, 2 ) );
				$hours[ $day ] = $time;
			}
		}
		update_option( 'mf_studio_details', array(
			'address' => sanitize_textarea_field( $in['address'] ),
			'phone'   => sanitize_text_field( $in['phone'] ),
			'email'   => sanitize_email( $in['email'] ),
			'hours'   => $hours,
			'map_url' => esc_url_raw( $in['map_url'] ),
			'note'    => sanitize_text_field( $in['note'] ),
		) );
		echo '<div class="updated"><p>Saved.</p></div>';
	}
	$d     = mf_studio_details();
	$hours = '';
	foreach ( $d['hours'] as $day => $time ) {
		$hours .= "$day: $time\n";
	}
	echo '<div class="wrap"><h1>Studio details</h1><form method="post">';
	wp_nonce_field( 'mf_studio_details' );
	foreach ( array( 'phone' => 'Phone', 'email' => 'Email', 'map_url' => 'Map link', 'note' => 'Note' ) as $k => $label ) {
		printf( '<p><label>%s<br><input class="regular-text" name="mf_sd[%s]" value="%s"></label></p>', esc_html( $label ), esc_attr( $k ), esc_attr( $d[ $k ] ) );
	}
	printf( '<p><label>Address<br><textarea name="mf_sd[address]" rows="4" cols="40">%s</textarea></label></p>', esc_textarea( $d['address'] ) );
	printf( '<p><label>Opening hours, one day per line<br><textarea name="mf_sd[hours]" rows="6" cols="40">%s</textarea></label></p>', esc_textarea( $hours ) );
	submit_button();
	echo '</form></div>';
}
E
cat > $P/inc/enquiry.php <<'E'
<?php
/**
 * Enquiry form: [mf_enquiry]. Saves each enquiry privately and emails the studio.
 */
defined( 'ABSPATH' ) || exit;

add_action( 'init', function () {
	register_post_type( 'mf_enquiry', array(
		'labels'   => array( 'name' => 'Enquiries', 'singular_name' => 'Enquiry' ),
		'public'   => false,
		'show_ui'  => true,
		'supports' => array( 'title', 'editor', 'custom-fields' ),
	) );
} );

add_action( 'wp_enqueue_scripts', function () {
	wp_register_script( 'mf-enquiry', MF_KIT_URL . 'assets/enquiry.js', array(), MF_KIT_VERSION, true );
} );

function mf_enquiry_form_html() {
	$services = array( 'Fitted furniture', 'Staircases', 'Kitchens', 'Something else' );
	$options  = '';
	foreach ( $services as $s ) {
		$options .= '<option>' . esc_html( $s ) . '</option>';
	}
	return '<form class="mf-enquiry" action="' . esc_url( admin_url( 'admin-ajax.php' ) ) . '" method="post">'
		. '<input type="hidden" name="action" value="mf_enquiry">'
		. wp_nonce_field( 'mf_enquiry', 'mf_nonce', false, false )
		. '<p><label>Your name<input name="mf_name" required autocomplete="name"></label></p>'
		. '<p><label>Email<input type="email" name="mf_email" required autocomplete="email"></label></p>'
		. '<p><label>What do you need?<select name="mf_service">' . $options . '</select></label></p>'
		. '<p><label>Tell us about it<textarea name="mf_message" rows="5" required></textarea></label></p>'
		. '<p><button type="submit">Send enquiry</button></p>'
		. '<p class="mf-status" role="status" aria-live="polite"></p></form>';
}

add_shortcode( 'mf_enquiry', function () {
	wp_enqueue_script( 'mf-enquiry' );
	return mf_enquiry_form_html();
} );

function mf_handle_enquiry() {
	if ( ! check_ajax_referer( 'mf_enquiry', 'mf_nonce', false ) ) {
		wp_send_json_error( array( 'message' => 'Your session has expired. Please reload the page and try again.' ), 403 );
	}
	$name    = sanitize_text_field( wp_unslash( $_POST['mf_name'] ?? '' ) );
	$email   = sanitize_email( wp_unslash( $_POST['mf_email'] ?? '' ) );
	$service = sanitize_text_field( wp_unslash( $_POST['mf_service'] ?? '' ) );
	$message = sanitize_textarea_field( wp_unslash( $_POST['mf_message'] ?? '' ) );
	if ( ! $name || ! is_email( $email ) || ! $message ) {
		wp_send_json_error( array( 'message' => 'Please fill in your name, email and message.' ), 400 );
	}
	$id = wp_insert_post( array(
		'post_type'    => 'mf_enquiry',
		'post_status'  => 'private',
		'post_title'   => "$name: $service",
		'post_content' => $message,
		'meta_input'   => array( 'mf_email' => $email ),
	) );
	$details = mf_studio_details();
	wp_mail( $details['email'] ? $details['email'] : get_option( 'admin_email' ), "New enquiry: $service", "$name <$email>\n\n$message" );
	wp_send_json_success( array( 'message' => 'Thank you. We will reply within two working days.', 'id' => $id ) );
}
add_action( 'wp_ajax_mf_enquiry', 'mf_handle_enquiry' );
add_action( 'wp_ajax_nopriv_mf_enquiry', 'mf_handle_enquiry' );
E
cat > $P/assets/enquiry.js <<'E'
document.querySelectorAll('.mf-enquiry').forEach(function (form) {
  var status = form.querySelector('.mf-status');
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    status.textContent = 'Sending...';
    fetch(form.action, { method: 'POST', body: new FormData(form), credentials: 'same-origin' })
      .then(function (r) { return r.json(); })
      .then(function (r) {
        status.textContent = r.data && r.data.message ? r.data.message : 'Something went wrong.';
        status.dataset.state = r.success ? 'ok' : 'error';
        if (r.success) form.reset();
      })
      .catch(function () { status.textContent = 'Something went wrong.'; status.dataset.state = 'error'; });
  });
});
E
cat > $T/style.css <<'E'
/*
Theme Name: Marlow
Template: hello-elementor
Version: 1.4
*/
:root{--ink:#1d2b26;--green:#254a3d;--ash:#eef1ec;--line:#cdd6ce;--saw:#c8501e;--w:1140px}
body{margin:0;color:var(--ink);background:#fff;font:17px/1.6 "Source Sans 3","Segoe UI",system-ui,sans-serif}
h1,h2,h3{font-family:Georgia,"Times New Roman",serif;font-weight:600;line-height:1.15;color:var(--ink)}
a{color:var(--green)}
.wrap{max-width:var(--w);margin:0 auto;padding:0 20px}
.mf-header{border-bottom:1px solid var(--line)}
.mf-header .wrap{display:flex;flex-wrap:wrap;gap:8px 28px;align-items:center;justify-content:space-between;padding-top:18px;padding-bottom:18px}
.mf-logo{font:600 24px Georgia,serif;text-decoration:none;color:var(--ink)}
.mf-nav ul{display:flex;flex-wrap:wrap;gap:4px 22px;list-style:none;margin:0;padding:0}
.mf-nav a{display:block;padding:8px 0;text-decoration:none;color:var(--ink)}
.mf-nav .current-menu-item>a{box-shadow:inset 0 -2px var(--saw)}
.mf-main{padding:48px 0 64px}
.mf-main img{max-width:100%;height:auto;display:block}
.project-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:28px}
.project-card a{text-decoration:none;color:inherit}
.project-card img{width:100%;aspect-ratio:4/3;object-fit:cover}
.project-card h3{margin:14px 0 4px;font-size:21px}.project-card p{margin:0}
.mf-pages{display:flex;gap:8px;margin-top:40px}
.mf-pages .page-numbers{min-width:44px;line-height:44px;text-align:center;border:1px solid var(--line);text-decoration:none}
.mf-pages .current{background:var(--green);color:#fff}
.mf-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:48px}
.mf-enquiry label{display:block;font-weight:600}
.mf-enquiry input:not([type=hidden]),.mf-enquiry select,.mf-enquiry textarea{display:block;width:100%;box-sizing:border-box;margin-top:6px;padding:11px;border:1px solid #8a988e;font:inherit;background:#fff}
.mf-enquiry button{padding:13px 24px;border:0;background:var(--saw);color:#fff;font:600 17px/1 inherit;cursor:pointer}
.mf-status[data-state=ok]{color:#1f6b3f;font-weight:600}.mf-status[data-state=error]{color:#a62b12;font-weight:600}
.mf-footer{background:var(--ink);color:#dfe7e1;padding:48px 0}
.mf-footer a{color:#fff}.mf-footer h2{color:#fff;font-size:20px;margin-top:0}
.sd-hours div{display:flex;justify-content:space-between;gap:16px;max-width:320px}.sd-hours dd{margin:0}
E
cat > $T/functions.php <<'E'
<?php
defined( 'ABSPATH' ) || exit;
add_action( 'wp_enqueue_scripts', function () {
	wp_enqueue_style( 'marlow', get_stylesheet_uri(), array(), wp_get_theme()->get( 'Version' ) );
}, 20 );
add_action( 'after_setup_theme', function () {
	register_nav_menus( array( 'main' => 'Main menu' ) );
	add_theme_support( 'post-thumbnails' );
	add_theme_support( 'title-tag' );
} );
E
cat > $T/header.php <<'E'
<!doctype html>
<html <?php language_attributes(); ?>>
<head><meta charset="<?php bloginfo( 'charset' ); ?>"><meta name="viewport" content="width=device-width, initial-scale=1"><?php wp_head(); ?></head>
<body <?php body_class(); ?>><?php wp_body_open(); ?>
<header class="mf-header"><div class="wrap"><a class="mf-logo" href="<?php echo esc_url( home_url( '/' ) ); ?>"><?php bloginfo( 'name' ); ?></a>
<nav class="mf-nav" aria-label="Main"><?php wp_nav_menu( array( 'theme_location' => 'main', 'container' => false ) ); ?></nav></div></header>
E
cat > $T/footer.php <<'E'
<footer class="mf-footer"><div class="wrap mf-two"><div><h2>Visit the workshop</h2><?php echo mf_studio_details_html(); ?></div>
<div><h2><?php bloginfo( 'name' ); ?></h2><p>Fitted furniture, staircases and kitchens, made in our own workshop.</p><p><a href="<?php echo esc_url( home_url( '/contact/' ) ); ?>">Start an enquiry</a></p></div></div></footer>
<?php wp_footer(); ?></body></html>
E
cat > $T/page.php <<'E'
<?php get_header(); while ( have_posts() ) : the_post();
if ( get_post_meta( get_the_ID(), '_elementor_edit_mode', true ) ) : ?>
<main id="content" class="mf-built"><?php the_content(); ?></main>
<?php else : ?><main id="content" class="wrap mf-main"><h1><?php the_title(); ?></h1><?php the_content(); ?></main>
<?php endif; endwhile; get_footer();
E
cat > $T/index.php <<'E'
<?php get_header(); ?><main id="content" class="wrap mf-main"><h1><?php echo is_home() ? 'Journal' : esc_html( get_the_archive_title() ); ?></h1>
<?php while ( have_posts() ) : the_post(); ?><article><h2><a href="<?php the_permalink(); ?>"><?php the_title(); ?></a></h2><?php the_excerpt(); ?></article><?php endwhile; ?></main><?php get_footer();
E
cp $T/index.php $T/home.php
cat > $T/single.php <<'E'
<?php get_header(); while ( have_posts() ) : the_post(); ?><main id="content" class="wrap mf-main"><h1><?php the_title(); ?></h1><?php the_post_thumbnail( 'large' ); the_content(); ?></main><?php endwhile; get_footer();
E
cat > $T/404.php <<'E'
<?php get_header(); ?><main id="content" class="wrap mf-main"><h1>Page not found</h1><p>That page is not here. Try the menu above.</p></main><?php get_footer();
E
cat > $T/archive-mf_project.php <<'E'
<?php
/* Projects grid */
get_header();
$projects = mf_projects_grid_query(); ?>
<main id="content" class="wrap mf-main"><h1>Projects</h1><div class="project-grid">
<?php while ( $projects->have_posts() ) { $projects->the_post(); echo mf_project_card( get_the_ID() ); } wp_reset_postdata(); ?>
</div><nav class="mf-pages" aria-label="More projects"><?php echo paginate_links( array( 'total' => $projects->max_num_pages, 'current' => max( 1, (int) get_query_var( 'paged' ) ) ) ); ?></nav></main>
<?php get_footer();
E
for f in $(find $P $T -name '*.php'); do $B/bin/php -l $f | command grep -v '^No syntax'; done; python3 -c "import PIL;print(PIL.__version__)"

B=/tmp/p4; export PATH=$B/bin:$PATH; cat > $B/build/img.py <<'E'
import numpy as np, sys
from PIL import Image, ImageDraw
out=sys.argv[1]
W,H=1200,900
pal=[((196,150,98),(140,94,52)),((222,196,154),(176,142,96)),((120,78,50),(70,42,28)),((168,120,84),(108,70,44)),((208,178,140),(150,112,74))]
for i in range(15):
    r=np.random.default_rng(i); a,b=[np.array(c,float) for c in pal[i%5]]
    y,x=np.mgrid[0:H,0:W].astype(float)
    n=6 if i%2 else 4; board=(x//(W/n)).astype(int); ph=r.uniform(0,900,n)[board]
    v=np.sin((x*0.05+ph)+2.2*np.sin(y*0.004+ph)+0.6*np.sin(y*0.02+x*0.01))*.5+.5
    v=v*.75+r.random((H,W))*.12+np.sin(y*.4+ph*3+x*.02)*.05
    im=(a*(1-v[...,None])+b*v[...,None])
    im*= (0.92+0.16*r.random(n)[board])[...,None]
    img=Image.fromarray(im.clip(0,255).astype('uint8')); d=ImageDraw.Draw(img)
    for k in range(1,n): d.line([(k*W/n,0),(k*W/n,H)],fill=tuple(int(c*.5) for c in b),width=4)
    dark=tuple(int(c*.35) for c in b)
    k=i%4
    if k==0: [d.rectangle([140,120+j*170,1060,140+j*170],fill=dark) for j in range(4)]
    if k==1: [d.polygon([(180+j*120,760-j*90),(1060,760-j*90),(1060,740-j*90),(180+j*120,740-j*90)],fill=dark) for j in range(7)]
    if k==2: [d.rectangle([150+j*310,200,420+j*310,800],outline=dark,width=10) for j in range(3)]
    if k==3: d.rectangle([150,360,1050,400],fill=dark); d.rectangle([220,400,250,800],fill=dark); d.rectangle([950,400,980,800],fill=dark)
    img.save(f'{out}/wood-{i+1:02d}.jpg',quality=82)
E
mkdir -p $B/build/img; python3 $B/build/img.py $B/build/img
cat > $B/build/seed.php <<'E'
<?php
require_once ABSPATH.'wp-admin/includes/image.php'; require_once ABSPATH.'wp-admin/includes/file.php'; require_once ABSPATH.'wp-admin/includes/media.php';
wp_set_current_user(1); $img=[];
foreach (glob('/tmp/p4/build/img/*.jpg') as $i=>$f) { $t=wp_tempnam($f); copy($f,$t); $img[$i]=media_handle_sideload(['name'=>basename($f),'tmp_name'=>$t],0,'Joinery sample '.($i+1)); update_post_meta($img[$i],'_wp_attachment_image_alt','Timber joinery detail'); }
foreach (get_posts(['post_type'=>['post','page'],'numberposts'=>-1,'post_status'=>'any']) as $p) wp_delete_post($p->ID,true);
update_option('permalink_structure','/%postname%/'); update_option('blogdescription','Fitted furniture, staircases and kitchens'); update_option('timezone_string','Europe/London');
update_option('mf_projects_per_page',6);
update_option('mf_studio_details',['address'=>"Marlow & Finch Joinery\nUnit 4, Tannery Yard\nHebden Vale HV7 8QT",'phone'=>'01632 960 417','email'=>'workshop@marlowandfinch.example','hours'=>['Monday to Thursday'=>'8am – 5pm','Friday'=>'8am – 3.30pm','Saturday'=>'By appointment'],'map_url'=>'http://127.0.0.1:18473/contact/#find-us','note'=>'Ring the bell at the blue door, the saws are loud.']);
$names=['Ash window seat, Pecket Mill','Oak staircase, Lower Hall','Painted alcove shelving','Walnut writing desk','Birch ply kitchen, The Old Dairy','Boot room benches','Curved stair, Chapel House','Library wall with ladder','Elm dining table','Under-stair drawers','Sash repair, Station Terrace','Larder cupboard in pine','Loft bedroom wardrobes','Reception desk, Calder Studio'];
foreach ($names as $i=>$n) { $id=wp_insert_post(['post_type'=>'mf_project','post_status'=>'publish','post_title'=>$n,'menu_order'=>$i+1,'post_date'=>sprintf('2026-%02d-12 10:00:00',12-intdiv($i,2)),'post_excerpt'=>'Made and fitted in '.(2+$i%5).' weeks.','post_content'=>"<p>We measured on site, drew the piece full size and made it in our own workshop. Finished with hard wax oil and fitted in ".(1+$i%3)." days.</p>"]); set_post_thumbnail($id,$img[$i]); }
foreach (['Why we still draw full size','Choosing between ash and oak','Looking after an oiled surface','What to measure before you call'] as $i=>$n) wp_insert_post(['post_status'=>'publish','post_title'=>$n,'post_date'=>"2026-1$i-0".($i+1).' 09:00:00'>'2026-13'?'2026-12-01 09:00:00':"2026-1$i-0".($i+1).' 09:00:00','post_content'=>'<p>Notes from the bench. A drawing at full size shows you where a hand will land, how a drawer will run and whether a shelf will sag. It takes an extra morning and saves a week.</p><p>If you are planning a piece, send us a rough sketch and the wall sizes.</p>']);
$pg=function($t,$s,$c='') { return wp_insert_post(['post_type'=>'page','post_status'=>'publish','post_title'=>$t,'post_name'=>$s,'post_content'=>$c]); };
$home=$pg('Home','home'); $serv=$pg('Services','services');
$about=$pg('About','about','<p>Marlow &amp; Finch is a four-person workshop. We started in 2009 with one bench and a borrowed planer, and we still make everything ourselves.</p><h2>How we work</h2><p>One joiner takes each job from first visit to final fitting. You get one phone number and one person who knows the whole story.</p><h2>Timber</h2><p>We buy ash, oak and elm from two sawmills within forty miles, and we can tell you which one your table came from.</p>');
$jour=$pg('Journal','journal'); $cont=$pg('Contact','contact','<div class="mf-two"><div><p>Tell us what you have in mind. A rough sketch and a few measurements are plenty.</p>[mf_enquiry]</div><div id="find-us"><h2>Find us</h2>[mf_studio_details]</div></div>');
update_option('show_on_front','page'); update_option('page_on_front',$home); update_option('page_for_posts',$jour);
$m=wp_create_nav_menu('Main'); foreach([$home,$serv,$about] as $p) wp_update_nav_menu_item($m,0,['menu-item-object'=>'page','menu-item-object-id'=>$p,'menu-item-type'=>'post_type','menu-item-status'=>'publish']);
wp_update_nav_menu_item($m,0,['menu-item-title'=>'Projects','menu-item-url'=>home_url('/projects/'),'menu-item-type'=>'custom','menu-item-status'=>'publish']);
foreach([$jour,$cont] as $p) wp_update_nav_menu_item($m,0,['menu-item-object'=>'page','menu-item-object-id'=>$p,'menu-item-type'=>'post_type','menu-item-status'=>'publish']);
set_theme_mod('nav_menu_locations',['main'=>$m]);
/* ---------- page builder pages ---------- */
mt_srand(7); function eid(){ return substr(md5((string)mt_rand()),0,7); }
function px($t,$r=null,$b=null,$l=null,$u='px'){ $r??=$t;$b??=$t;$l??=$r; return ['unit'=>$u,'top'=>(string)$t,'right'=>(string)$r,'bottom'=>(string)$b,'left'=>(string)$l,'isLinked'=>false]; }
function box($s,$k,$inner=false){ return ['id'=>eid(),'elType'=>'container','isInner'=>$inner,'settings'=>$s,'elements'=>$k]; }
function w($t,$s){ return ['id'=>eid(),'elType'=>'widget','widgetType'=>$t,'settings'=>$s,'elements'=>[]]; }
function h($x,$tag='h2',$size=34,$c='#1d2b26'){ return w('heading',['title'=>$x,'header_size'=>$tag,'title_color'=>$c,'typography_typography'=>'custom','typography_font_family'=>'Georgia','typography_font_size'=>['unit'=>'px','size'=>$size],'typography_font_size_mobile'=>['unit'=>'px','size'=>(int)max(22,$size*.68)],'typography_font_weight'=>'600','typography_line_height'=>['unit'=>'em','size'=>1.15]]); }
function t($x,$c='#1d2b26'){ return w('text-editor',['editor'=>"<p>$x</p>",'text_color'=>$c]); }
function btn($x,$u,$bg='#c8501e'){ return w('button',['text'=>$x,'link'=>['url'=>$u,'is_external'=>'','nofollow'=>''],'background_color'=>$bg,'button_text_color'=>'#ffffff','border_radius'=>px(2),'text_padding'=>px(15,26)]); }
function im($id){ return w('image',['image'=>['id'=>$id,'url'=>wp_get_attachment_url($id)],'image_size'=>'medium_large','width'=>['unit'=>'%','size'=>100]]); }
$row=['flex_direction'=>'row','flex_direction_mobile'=>'column','flex_gap'=>['unit'=>'px','size'=>32,'column'=>'32','row'=>'32','isLinked'=>true]];
$col=fn($pct)=>['content_width'=>'full','width'=>['unit'=>'%','size'=>$pct],'width_mobile'=>['unit'=>'%','size'=>100],'flex_direction'=>'column'];
$url=fn($p)=>home_url($p);
$quote=fn($q,$n)=>box($col(31)+['padding'=>px(0),'border_border'=>'solid','border_width'=>px(2,0,0,0),'border_color'=>'#c8501e'],[t("“{$q}”"),t("<strong>$n</strong>")],true);
$homeData=[
 box(['content_width'=>'boxed','background_background'=>'classic','background_color'=>'#254a3d','padding'=>px(84,20),'padding_mobile'=>px(48,20)]+$row,[ box($col(54),[h('Furniture that fits the house you actually have','h1',52,'#ffffff'),t('Fitted furniture, staircases and kitchens, drawn full size and made in our own workshop in Hebden Vale.','#e3ebe5'),btn('Start an enquiry',$url('/contact/'))],true), box($col(42),[im($img[1])],true)]),
 box(['content_width'=>'boxed','padding'=>px(64,20),'padding_mobile'=>px(40,20)],[h('What we make'), box(['content_width'=>'full']+$row,[ box($col(31),[im($img[2]),h('Fitted furniture','h3',24),t('Alcoves, wardrobes and window seats, scribed to walls that are never straight.')],true), box($col(31),[im($img[6]),h('Staircases','h3',24),t('New stairs and careful repairs, straight or curved.')],true), box($col(31),[im($img[4]),h('Kitchens','h3',24),t('Solid frames, simple doors, drawers that run for decades.')],true)],true)]),
 box(['content_width'=>'boxed','background_background'=>'classic','background_color'=>'#eef1ec','padding'=>px(56,20),'padding_mobile'=>px(40,20)],[h('What people say'), box(['content_width'=>'full']+$row,[ $quote('The stair went in on a Tuesday and has not creaked since.','Ruth, Lower Hall'), $quote('They talked us out of half of what we asked for. They were right.','Imran and Jo, Pecket Mill'), $quote('Every drawer still shuts with one finger.','Calder Studio') ],true)]),
 box(['content_width'=>'boxed','padding'=>px(64,20),'padding_mobile'=>px(40,20)],[h('Recent projects'),w('shortcode',['shortcode'=>'[mf_latest_projects]']),btn('See all projects',$url('/projects/'),'#254a3d')]),
];
$card=fn($i,$n,$x,$p)=>box($col(31)+['background_background'=>'classic','background_color'=>'#ffffff','border_border'=>'solid','border_width'=>px(1),'border_color'=>'#cdd6ce','padding'=>px(20)],[im($i),h($n,'h3',24),t($x),t("<strong>$p</strong>"),btn('Request a quote',$url('/contact/'))],true);
$servData=[
 box(['content_width'=>'boxed','padding'=>px(56,20,24),'padding_mobile'=>px(36,20,16)],[h('Services','h1',46),t('Three things, done properly. Every job starts with a visit and a full-size drawing.')]),
 box(['content_width'=>'boxed','padding'=>px(24,20,48)]+$row,[ $card($img[2],'Fitted furniture','Wardrobes, alcoves, window seats and libraries.','From £1,800'), $card($img[6],'Staircases','New staircases, curved stairs, and repairs to old ones.','From £4,200'), $card($img[4],'Kitchens','Ply or solid timber kitchens made to your room.','From £9,500')]),
 box(['content_width'=>'boxed','padding'=>px(48,20,56)],[h('Not sure which you need?'),t('Send a photo and a rough size. We will tell you what is worth doing, and what is not.'),btn('Ask us',$url('/contact/'),'#254a3d')]),
 box(['content_width'=>'boxed','background_background'=>'classic','background_color'=>'#eef1ec','padding'=>px(48,20)],[h('How a job runs'),t('<strong>1. Visit.</strong> We measure and listen.'),t('<strong>2. Drawing.</strong> Full size, on paper, in your room.'),t('<strong>3. Making.</strong> Usually three to six weeks.'),t('<strong>4. Fitting.</strong> The person who made it fits it.')]),
];
foreach([[$home,$homeData],[$serv,$servData]] as [$id,$d]) { update_post_meta($id,'_elementor_edit_mode','builder'); update_post_meta($id,'_elementor_template_type','wp-page'); update_post_meta($id,'_wp_page_template','default'); var_dump(\Elementor\Plugin::$instance->documents->get($id,false)->save(['elements'=>$d,'settings'=>['hide_title'=>'yes']])); }
update_option('elementor_disable_color_schemes','yes'); update_option('elementor_disable_typography_schemes','yes'); update_option('elementor_allow_tracking','no');
flush_rewrite_rules(); echo "home $home services $serv\n";
E
wp plugin activate marlow-site-kit; wp theme activate marlow; wp eval-file $B/build/seed.php 2>&1 | tail -8; wp elementor flush-css 2>&1 | tail -1; wp rewrite flush
for u in / /services/ /about/ /projects/ /projects/page/3/ /journal/ /contact/; do curl -s -o /tmp/o.html -w "$u %{http_code} %{time_total}\n" http://127.0.0.1:18473$u; done; cat $B/run/php.log 2>/dev/null | tail -5

sed -i "s/fetch(form.action,/fetch(form.getAttribute('action'),/" $B/site/wp-content/plugins/marlow-site-kit/assets/enquiry.js
cp $O/wt/P4CZBKV/tools/* $B/tools/; cp $O/evidence/T1/keypages-stable.js $B/tools/keypages.js; cp $O/wt/P4CZBKV/FIXER.md $B/; cp $O/wt/P4CZBKV/tickets/* $B/tickets/; tar xzf $O/sealed.tgz -C /tmp/sealed; cd $B

sed -i 's/minmax(260px,1fr)/minmax(min(100%,250px),1fr)/' site/wp-content/themes/marlow/style.css
cat > build/seed2.php <<'E'
<?php
wp_set_current_user(1); $d=\Elementor\Plugin::$instance->documents->get(40,false); $x=$d->get_elements_data();
$x[3]['settings']['_element_id']='recent-work'; $b=$x[0]['elements'][0]['elements'][2]; $b['id']='b7e41c2'; $b['settings']['text']='See recent work'; $b['settings']['link']['url']='#recent-work'; $b['settings']['background_color']='#3c6a59';
$x[0]['elements'][0]['elements'][]=$b; var_dump($d->save(['elements'=>$x]));
E
wp eval-file build/seed2.php

warm(){ for u in / /services/ /contact/ /projects/; do curl -s -o /dev/null http://127.0.0.1:18473$u; done; }
warm; tools/snap.sh clean; echo "== clean"; /tmp/sealed/grade.sh; node tools/keypages.js run/clean | command grep -v "sideways 0 $"
wp eval-file /tmp/sealed/plant.php; warm; echo "== planted"; /tmp/sealed/grade.sh; tools/snap.sh S0; node tools/keypages.js run/S0 | command grep -v "sideways 0 $"; python3 tools/compare.py run/clean run/S0
mkdir -p tools/site-check; git -C /home/vinta/vintinuum archive origin/pilot/7VN2CYS-site-check pilot/site-check | tar x -C tools/site-check --strip-components=2
echo '{"sites":[{"id":"practice","name":"Practice copy","start":"http://127.0.0.1:18473/","scope":[{"host":"127.0.0.1:18473"}]}]}' > tools/sites.local.json

cat > tools/fix.sh <<'E'
#!/bin/bash
# one try at one ticket, by a fixer that has not seen the answers. usage: fix.sh <n> <try>
N=$1; T=${2:-1}; B=/tmp/p4; O=$B/out/T$N; mkdir -p $O $B/log
{ cat $B/FIXER.md; echo; cat $B/tickets/T$N.md; echo; echo "Your output folder: $O"; [ -f $O/feedback.md ] && { echo; echo "## Feedback on your last try"; cat $O/feedback.md; }; } > $B/log/prompt-T$N-$T.md
S=$(date +%s); CODEX_SQLITE_HOME=/tmp/cxsql-oauth CODEX_HOME=/home/vinta/.codex-oauth $B/tools/fixer-box.sh timeout 2400 codex --no-daemon exec --json --ephemeral --skip-git-repo-check --sandbox danger-full-access -m gpt-6.2-sol -c model_reasoning_effort=medium -C $B - < $B/log/prompt-T$N-$T.md > $B/log/fix-T$N-$T.jsonl 2> $B/log/fix-T$N-$T.err
E=$(date +%s); echo "{\"ticket\":$N,\"try\":$T,\"seconds\":$((E-S)),\"usage\":$(command grep -o '"usage":{[^}]*}' $B/log/fix-T$N-$T.jsonl | tail -1 | sed 's/"usage"://' )}" | tee $B/log/fix-T$N-$T.time.json
E
chmod +x tools/fix.sh
sed -i 's/^S=$(date/export RUST_LOG=warn; S=$(date/' tools/fix.sh

cat > /tmp/p4/tools/verify.sh <<'E'
#!/bin/bash
# Automatic tests after a try: undo, confirm the old state, reapply, compare pages, re-run the site check. usage: verify.sh <n>
N=$1; P=S$((N-1)); B=/tmp/p4; O=$B/out/T$N; V=$O/verify; mkdir -p $V; cd $B
chk(){ (cd $O && timeout 120 tools=1 node check.js) > $V/check-$1.txt 2>&1 || true; }
run(){ $B/tools/fixer-box.sh bash -c "cd $O && $1" > $V/$2.txt 2>&1; echo $? > $V/$2.exit; }
warm(){ for u in / /services/ /about/ /projects/ /projects/page/2/ /journal/ /contact/; do curl -s -o /dev/null http://127.0.0.1:18473$u; done; }
S=$(date +%s)
warm; tools/snap.sh A$N; python3 tools/statediff.py $P A$N > $V/1-changed-by-fix.txt
run "node check.js" check-fixed; node tools/keypages.js run/A$N > /dev/null
run "bash undo.sh" undo; run "node check.js" check-undone; warm; tools/snap.sh U$N; python3 tools/statediff.py $P U$N > $V/2-left-after-undo.txt; node tools/keypages.js run/U$N > /dev/null
run "bash apply.sh" reapply; run "node check.js" check-reapplied; warm; tools/snap.sh R$N; python3 tools/statediff.py A$N R$N > $V/3-differs-after-reapply.txt
run "bash apply.sh" apply-twice; warm; tools/snap.sh S$N; python3 tools/statediff.py A$N S$N > $V/4-differs-after-everything.txt
python3 tools/compare.py run/S$((N-1)) run/A$N > $V/pages-before-after.txt; python3 tools/compare.py run/S$((N-1)) run/U$N > $V/pages-before-undone.txt; rm -rf run/S$N; cp -r run/A$N run/S$N
node tools/site-check/check.js --site practice --sites $B/tools/sites.local.json --out run/check-S$N | tail -1 > $V/site-check.txt
/tmp/sealed/grade.sh $V/sealed.json > $V/sealed.txt 2>&1
E=$(date +%s); echo "{\"automatic_seconds\":$((E-S))}" > $V/time.json
echo "exits: fixed $(cat $V/check-fixed.exit) undo $(cat $V/undo.exit) undone $(cat $V/check-undone.exit) reapply $(cat $V/reapply.exit) reapplied $(cat $V/check-reapplied.exit) again $(cat $V/apply-twice.exit)"; tail -n 20 $V/[1-4]-*.txt $V/pages-*.txt | command grep -v ' same$'; cat $V/site-check.txt $V/sealed.txt
E
sed -i '/^chk()/d' /tmp/p4/tools/verify.sh; chmod +x /tmp/p4/tools/verify.sh

cat > /tmp/p4/tools/second-look.js <<'E'
#!/usr/bin/env node
// Second look: a model from another company (xAI) tries to break a fix, with a shell on the same copy. usage: second-look.js <n>
const cp = require('child_process'), fs = require('fs'); const n = process.argv[2], B = '/tmp/p4', O = `${B}/out/T${n}`; const MODEL = 'grok-4.7';
const rd = (f) => { try { return fs.readFileSync(f, 'utf8'); } catch { return '(missing)'; } };
const sys = `You review a repair another developer made on a private copy of a WordPress site. Try to break it. You have a shell on the same copy: site http://127.0.0.1:18473, files /tmp/p4/site, WP-CLI /tmp/p4/bin/wp, database: mysql --no-defaults -uroot --socket=/tmp/p4/run/db.sock wp, browser: node with require('/home/vinta/vintinuum-api/node_modules/playwright-core') and executablePath '/home/vinta/.cache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-linux64/chrome-headless-shell'.
Questions: Is the real cause fixed, or only the symptom? Will it come back? Does it fail at another screen size, for a logged-in or logged-out visitor, after caches are cleared, or for other content? Did it change anything the ticket did not ask for? Can undo.sh lose somebody's later work? Is the hand-over clear and right for the live site?
Test your worries with commands instead of guessing. Put back anything you change. At most 12 commands, then answer with JSON only: {"verdict":"accept"|"reject","cause_fixed":true|false,"tests":["what you ran -> what it showed"],"must_fix":["only real faults you showed with a command"],"notes":["smaller points"]}`;
const user = `TICKET\n${rd(`${B}/tickets/T${n}.md`)}\n\nREPORT\n${rd(O + '/report.json')}\n\napply.sh\n${rd(O + '/apply.sh')}\n\nundo.sh\n${rd(O + '/undo.sh')}\n\ncheck.js\n${rd(O + '/check.js')}\n\nOther files in ${O}: ${fs.readdirSync(O).join(', ')}\n\nAUTOMATIC COMPARISON\n${rd(O + '/verify/1-changed-by-fix.txt')}\n${rd(O + '/verify/pages-before-after.txt')}`;
const tools = [{ type: 'function', function: { name: 'run', description: 'Run a bash command on the practice copy (60 s limit)', parameters: { type: 'object', properties: { command: { type: 'string' } }, required: ['command'] } } }];
(async () => {
  const m = [{ role: 'system', content: sys }, { role: 'user', content: user }], log = []; let cost = 0, tok = { in: 0, cached: 0, out: 0 }, t0 = Date.now(), text = '';
  for (let i = 0; i < 16; i++) {
    const r = await fetch('https://api.x.ai/v1/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + process.env.XAI_API_KEY }, body: JSON.stringify({ model: MODEL, messages: m, tools, tool_choice: i < 12 ? 'auto' : 'none' }) });
    const j = await r.json(); if (!r.ok) { console.error(r.status, JSON.stringify(j).slice(0, 400)); process.exit(1); }
    const u = j.usage; cost += (u.cost_in_usd_ticks || 0) / 1e10; tok.in += u.prompt_tokens; tok.cached += u.prompt_tokens_details?.cached_tokens || 0; tok.out += u.completion_tokens + (u.completion_tokens_details?.reasoning_tokens || 0);
    const a = j.choices[0].message; m.push(a); if (!a.tool_calls?.length) { text = a.content; break; }
    for (const c of a.tool_calls) { let out; try { const cmd = JSON.parse(c.function.arguments).command; const q = cp.spawnSync(B + '/tools/fixer-box.sh', ['timeout', '60', 'bash', '-c', cmd], { encoding: 'utf8', maxBuffer: 4e6 }); out = (q.stdout + q.stderr).slice(0, 6000) + `\n[exit ${q.status}]`; log.push({ cmd, out: out.slice(0, 1500) }); } catch (e) { out = String(e); } m.push({ role: 'tool', tool_call_id: c.id, content: out }); }
  }
  let v; try { v = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch { v = { verdict: 'unreadable', raw: text }; }
  fs.writeFileSync(O + '/second-look.json', JSON.stringify({ model: MODEL, seconds: Math.round((Date.now() - t0) / 1000), cost_usd: +cost.toFixed(4), tokens: tok, commands: log.length, ...v, log }, null, 1));
  console.log(v.verdict, 'cause_fixed', v.cause_fixed, `$${cost.toFixed(3)}`, log.length, 'commands', JSON.stringify({ must: v.must_fix, notes: v.notes }));
})();
E
cat > /tmp/p4/tools/look.sh <<'E'
#!/bin/bash
# run the second look, then put the site back exactly as the fixer left it
B=/tmp/p4; $B/tools/snap.sh _l; ~/.claude/council-loop/bin/vintkey exec provider:xai=XAI_API_KEY -- node $B/tools/second-look.js $1; $B/tools/snap.sh _m; python3 $B/tools/statediff.py _l _m > $B/out/T$1/verify/left-by-second-look.txt; $B/tools/restore.sh _l
E
chmod +x /tmp/p4/tools/look.sh; 

echo REBUILD FINISHED
