(() => {
const code = (...lines) => lines.join("\n");
const command = (label, language, value) => ({ type: "code", label, language, value });
const para = (value) => ({ type: "paragraph", value });
const note = (value, tone = "warning") => ({ type: "note", value, tone });
const list = (items, ordered = false) => ({ type: ordered ? "ordered" : "list", items });
const table = (headers, rows, commandColumn = -1) => ({ type: "table", headers, rows, commandColumn });
const diagram = (value) => ({ type: "diagram", value });
// TASK: wordpress-docker-ubuntu
const wordpressTask = {
        id: "wordpress-docker-ubuntu",
        title: "Install WordPress with Docker on your Ubuntu",
        steps: [
          {
            title: "Architecture",
            subtitle: "Understand what this setup connects",
            blocks: [
              para("This guide puts WordPress in its own Docker Compose project. WordPress joins a private database network and the shared web-proxy network; MariaDB is not exposed on a public port. WordPress files use a bind mount, and MariaDB data uses a persistent Docker volume."),
              diagram(code(
                "Internet → Cloudflare HTTPS → Existing Cloudflare Tunnel",
                "├── Existing Nginx → CourseCraft → MongoDB",
                "└── [[WORDPRESS_CONTAINER]]:80 → [[DATABASE_CONTAINER]]",
                "     ├── [[PRIVATE_NETWORK]] network → MariaDB",
                "     └── [[PROXY_NETWORK]] network → Cloudflared"
              )),
              note("The example assumes Docker Compose is installed, Cloudflared runs in Docker, and WordPress is a fresh installation. Verify the live server configuration first. Do not change the existing CourseCraft route, expose database ports, or install PHP directly on Ubuntu.")
            ]
          },
          {
            title: "Check the server",
            subtitle: "Confirm Docker and available resources",
            blocks: [
              para("SSH into the server with your existing account, then check the installed tools, networks, memory, and disk space."),
              command("Check Docker and server resources", "Shell", code(
                "docker --version",
                "docker compose version",
                "docker ps",
                "docker network ls",
                "free -h",
                "df -h"
              )),
              note("Use sudo before Docker commands if your account lacks Docker permissions. Docker access is effectively root-level access; grant it only to trusted administrators.")
            ]
          },
          {
            title: "Create project folders",
            subtitle: "Prepare a separate directory for WordPress",
            blocks: [
              command("Create the project and working folders", "Shell", code(
                "sudo mkdir -p \"[[PROJECT_PATH]]\"",
                "sudo chown \"$USER\":\"$(id -gn)\" \"[[PROJECT_PATH]]\"",
                "cd \"[[PROJECT_PATH]]\"",
                "mkdir -p html config backups",
                "chmod 700 backups"
              )),
              para("After installation, the directory will contain compose.yaml, .env, config/php.ini, the WordPress files under html/, and backups/."),
              command("Expected top-level structure", "Text", code(
                "[[PROJECT_PATH]]/",
                "├── compose.yaml",
                "├── .env",
                "├── config/",
                "│   └── php.ini",
                "├── html/",
                "│   ├── wp-admin/",
                "│   ├── wp-content/",
                "│   └── wp-includes/",
                "└── backups/"
              ))
            ]
          },
          {
            title: "Create the shared proxy network",
            subtitle: "Connect WordPress to the existing web proxy",
            blocks: [
              para("Create the network only if it does not already exist."),
              command("Create the network if missing", "Shell", code(
                "docker network inspect [[PROXY_NETWORK]] >/dev/null 2>&1 || docker network create [[PROXY_NETWORK]]"
              )),
              note("Do not remove or recreate networks used by CourseCraft.")
            ]
          },
          {
            title: "Create environment variables",
            subtitle: "Set the public URL and database credentials",
            blocks: [
              para("Run this once for a new installation. The database passwords are generated on the server and written to a protected .env file."),
              command("Create .env if it does not already exist", "Shell", code(
                "cd \"[[PROJECT_PATH]]\"",
                "umask 077",
                "if [ ! -e .env ]; then",
                "  cat > .env <<ENV",
                "WP_URL=[[SITE_URL]]",
                "MYSQL_DATABASE=wordpress",
                "MYSQL_USER=wordpress",
                "MYSQL_PASSWORD=$(openssl rand -hex 24)",
                "MYSQL_ROOT_PASSWORD=$(openssl rand -hex 24)",
                "ENV",
                "fi",
                "chmod 600 .env",
                "umask 022"
              )),
              note("Do not regenerate database passwords after the database has been initialized. Edit .env before installation if you need different values. Never publish or commit this file to Git.", "danger")
            ]
          },
          {
            title: "Create PHP configuration",
            subtitle: "Set upload and request limits for WordPress",
            blocks: [
              command("Open the PHP configuration file", "Shell", code("nano \"[[PROJECT_PATH]]/config/php.ini\"")),
              command("Paste these settings into php.ini", "INI", code(
                "file_uploads = On",
                "memory_limit = 256M",
                "upload_max_filesize = 64M",
                "post_max_size = 72M",
                "max_execution_time = 300",
                "max_input_time = 300",
                "max_input_vars = 5000"
              )),
              para("Save with Ctrl+O, press Enter, then exit with Ctrl+X."),
              note("Cloudflare also enforces its own request-size limits. Increasing PHP limits alone does not bypass them.")
            ]
          },
          {
            title: "Create Docker Compose configuration",
            subtitle: "Define WordPress, MariaDB, networks, and storage",
            blocks: [
              command("Open compose.yaml", "Shell", code("nano \"[[PROJECT_PATH]]/compose.yaml\"")),
              command("Paste this Compose configuration", "YAML", code(
                "name: [[COMPOSE_PROJECT]]",
                "services:",
                "  wordpress:",
                "    image: wordpress:php8.3-apache",
                "    container_name: [[WORDPRESS_CONTAINER]]",
                "    restart: unless-stopped",
                "    depends_on:",
                "      mariadb:",
                "        condition: service_healthy",
                "    environment:",
                "      WORDPRESS_DB_HOST: mariadb:3306",
                "      WORDPRESS_DB_NAME: ${MYSQL_DATABASE}",
                "      WORDPRESS_DB_USER: ${MYSQL_USER}",
                "      WORDPRESS_DB_PASSWORD: ${MYSQL_PASSWORD}",
                "      WORDPRESS_CONFIG_EXTRA: |",
                "        define('WP_HOME', '[[SITE_URL]]');",
                "        define('WP_SITEURL', '[[SITE_URL]]');",
                "        define('FORCE_SSL_ADMIN', true);",
                "        define('WP_MEMORY_LIMIT', '256M');",
                "        define('DISALLOW_FILE_EDIT', true);",
                "    volumes:",
                "      - ./html:/var/www/html",
                "      - ./config/php.ini:/usr/local/etc/php/conf.d/custom.ini:ro",
                "    networks:",
                "      - wordpress-private",
                "      - [[PROXY_NETWORK]]",
                "  mariadb:",
                "    image: mariadb:11.4",
                "    container_name: [[DATABASE_CONTAINER]]",
                "    restart: unless-stopped",
                "    environment:",
                "      MARIADB_DATABASE: ${MYSQL_DATABASE}",
                "      MARIADB_USER: ${MYSQL_USER}",
                "      MARIADB_PASSWORD: ${MYSQL_PASSWORD}",
                "      MARIADB_ROOT_PASSWORD: ${MYSQL_ROOT_PASSWORD}",
                "    volumes:",
                "      - mariadb_data:/var/lib/mysql",
                "    healthcheck:",
                "      test: [\"CMD\", \"healthcheck.sh\", \"--connect\", \"--innodb_initialized\"]",
                "      interval: 10s",
                "      timeout: 5s",
                "      retries: 10",
                "      start_period: 30s",
                "    networks:",
                "      - wordpress-private",
                "volumes:",
                "  mariadb_data:",
                "    name: [[DATABASE_VOLUME]]",
                "networks:",
                "  wordpress-private:",
                "    driver: bridge",
                "  [[PROXY_NETWORK]]:",
                "    external: true"
              )),
              note("No ports entries are needed. Apache listens on port 80 inside the WordPress container; MariaDB listens on 3306 only inside the private network. These image tags select release series, not immutable versions; review updates before a production deployment.")
            ]
          },
          {
            title: "Start WordPress",
            subtitle: "Validate the configuration, pull images, and launch",
            blocks: [
              command("Start and inspect the project", "Shell", code(
                "cd \"[[PROJECT_PATH]]\"",
                "docker compose config --quiet",
                "docker compose pull",
                "docker compose up -d",
                "docker compose ps",
                "docker compose logs --tail=50",
                "ls -la html"
              )),
              note("Expected: the database is healthy and the WordPress container is running. The WordPress image populates an empty html folder automatically. Do not replace an existing installation with an empty bind mount without migrating its data.", "success"),
              para("Test the internal web service. A redirect to the configured HTTPS site is normal."),
              command("Check the WordPress container from the proxy network", "Shell", code(
                "docker run --rm --network [[PROXY_NETWORK]] curlimages/curl -I http://[[WORDPRESS_CONTAINER]]:80/"
              ))
            ]
          },
          {
            title: "Connect the existing Cloudflare Tunnel",
            subtitle: "Attach Cloudflared to the shared proxy network",
            blocks: [
              para("Find the actual Cloudflared container name first. Replace the example name in the command if your container is named differently."),
              command("List running container names and images", "Shell", code("docker ps --format 'table {{.Names}}\\t{{.Image}}'")),
              command("Connect Cloudflared to the proxy network", "Shell", code("docker network connect [[PROXY_NETWORK]] cloudflared")),
              note("If Cloudflared is already connected to this network, skip the connect command. The example uses the container name cloudflared; replace that literal if docker ps shows a different name."),
              command("Verify both containers are on the network", "Shell", code(
                "docker network inspect [[PROXY_NETWORK]] --format '{{range .Containers}}{{println .Name}}{{end}}'"
              )),
              para("For a persistent connection, locate the existing Cloudflared Compose project and inspect its actual configuration file before editing."),
              command("Find the Cloudflared Compose project and file", "Shell", code(
                "docker inspect cloudflared --format '{{index .Config.Labels \"com.docker.compose.project.working_dir\"}}'",
                "docker inspect cloudflared --format '{{index .Config.Labels \"com.docker.compose.project.config_files\"}}'"
              )),
              command("Example fragment only — merge into the existing Compose file", "YAML", code(
                "services:",
                "  cloudflared:",
                "    # Keep the existing image, command, credentials, and settings.",
                "    networks:",
                "      - default # Retain the networks already in your file.",
                "      - [[PROXY_NETWORK]]",
                "networks:",
                "  [[PROXY_NETWORK]]:",
                "    external: true"
              )),
              note("Back up the actual Compose file first. Preserve its existing services and networks. Validate with docker compose config --quiet from that project directory using the same options normally used there. Apply persistent changes during a maintenance window; recreating Cloudflared can briefly interrupt CourseCraft traffic. If it is not Compose-managed, retain the network in its own deployment configuration.", "danger")
            ]
          },
          {
            title: "Add the public domain in Cloudflare",
            subtitle: "Route the hostname to the WordPress container",
            blocks: [
              para("For a remotely managed tunnel, open the Cloudflare Zero Trust dashboard, choose the existing CourseCraft tunnel, then add a Published application route (also called a public hostname)."),
              table(["Setting", "Value"], [
                ["Subdomain", "[[SUBDOMAIN]]"],
                ["Domain", "[[DOMAIN]]"],
                ["Path", "Leave empty"],
                ["Service type", "HTTP"],
                ["Service URL", "[[CLOUDFLARE_SERVICE_URL]]"]
              ]),
              note("Keep the existing CourseCraft route unchanged. Cloudflare handles visitor HTTPS. This tunnel setup needs no public IP, router port forwarding, or Certbot configuration."),
              para("If the tunnel is locally managed with config.yml, add an ingress rule for this hostname and place it before the final catch-all rule. Preserve existing routes and create the matching DNS tunnel route."),
              command("Example local ingress rule", "YAML", code(
                "- hostname: [[SITE_HOST]]",
                "  service: [[CLOUDFLARE_SERVICE_URL]]"
              )),
              note("Validate local ingress configuration before restarting Cloudflared. Do not mix dashboard-managed routes with local ingress management.")
            ]
          },
          {
            title: "Complete WordPress installation",
            subtitle: "Finish setup in the browser",
            blocks: [
              para("Open https://[[SITE_HOST]] after publishing the route."),
              note("Until setup is complete, someone who reaches the installer may be able to claim the site. If possible, temporarily protect the route with Cloudflare Access limited to your account, then remove that restriction when the site is ready for visitors.", "danger"),
              list([
                "Select a language.",
                "Enter a site title.",
                "Choose a unique administrator username; avoid “admin”.",
                "Set a strong password and enter your email.",
                "Click Install WordPress.",
                "Log in at https://[[SITE_HOST]]/wp-admin.",
                "Check Settings → Permalinks and Tools → Site Health.",
                "Confirm CourseCraft still opens normally."
              ], true)
            ]
          },
          {
            title: "Edit WordPress files directly",
            subtitle: "Know where the site configuration and content live",
            blocks: [
              table(["File or action", "Path or command"], [
                ["WordPress configuration", "sudo nano [[PROJECT_PATH]]/html/wp-config.php"],
                ["PHP configuration", "nano [[PROJECT_PATH]]/config/php.ini"],
                ["Themes", "[[PROJECT_PATH]]/html/wp-content/themes/"],
                ["Plugins", "[[PROJECT_PATH]]/html/wp-content/plugins/"],
                ["Uploads", "[[PROJECT_PATH]]/html/wp-content/uploads/"],
                ["Apache rules", "[[PROJECT_PATH]]/html/.htaccess"],
                ["Compose configuration", "[[PROJECT_PATH]]/compose.yaml"],
                ["Container shell", "docker exec -it [[WORDPRESS_CONTAINER]] bash"],
                ["PHP version", "cd [[PROJECT_PATH]] && docker compose exec wordpress php -v"]
              ], 1),
              para("WordPress file changes are visible in the container immediately, although caching may delay what visitors see. Prefer child themes or custom plugins instead of modifying core or third-party theme files that updates can overwrite. The environment variables and WORDPRESS_CONFIG_EXTRA are the primary configuration source."),
              para("VS Code Remote - SSH can open [[PROJECT_PATH]] on the server. WordPress files may be owned by www-data inside the container; use sudoedit or controlled group permissions for selected custom theme files when needed."),
              note("Never use chmod -R 777 or indiscriminately change ownership of the whole database or website."),
              command("Apply PHP or Compose changes", "Shell", code(
                "cd \"[[PROJECT_PATH]]\"",
                "# PHP configuration changes:",
                "docker compose restart wordpress",
                "# Compose or environment changes:",
                "docker compose up -d"
              )),
              note("Changing database password variables after initialization does not change the existing MariaDB account password. Rotate it in MariaDB and coordinate the WordPress configuration separately.")
            ]
          },
          {
            title: "Back up WordPress",
            subtitle: "Back up both the database and site files",
            blocks: [
              para("For a consistent backup, use a maintenance window with no writes. This example briefly stops only WordPress while it dumps the database and archives the files."),
              command("Create a protected backup", "Shell", code(
                "cd \"[[PROJECT_PATH]]\"",
                "stamp=$(date +%Y%m%d-%H%M%S)",
                "umask 077",
                "mkdir -p \"backups/$stamp\"",
                "docker compose stop wordpress",
                "docker compose exec -T mariadb sh -c \\",
                "  'exec mariadb-dump --single-transaction --quick -u\"$MARIADB_USER\" -p\"$MARIADB_PASSWORD\" \"$MARIADB_DATABASE\"' \\",
                "  > \"backups/$stamp/database.sql\"",
                "sudo tar -czf \"backups/$stamp/wordpress-files.tar.gz\" html config compose.yaml .env",
                "sudo chmod 600 \"backups/$stamp/wordpress-files.tar.gz\"",
                "docker compose start wordpress"
              )),
              note("If the backup fails, restart WordPress and investigate before proceeding. Check that the SQL dump is nonempty and inspect the archive with sudo tar -tzf backups/<timestamp>/wordpress-files.tar.gz. The archive contains database credentials. Keep encrypted copies off the server and test recovery in a separate environment. Do not copy live MariaDB data files instead of a database dump.", "danger")
            ]
          },
          {
            title: "Update safely",
            subtitle: "Back up first and review compatibility",
            blocks: [
              para("Before updating, make a verified backup. Review WordPress, PHP, and MariaDB compatibility and release notes."),
              command("Pull and start the WordPress image", "Shell", code(
                "cd \"[[PROJECT_PATH]]\"",
                "docker compose pull wordpress",
                "docker compose up -d wordpress",
                "docker compose ps"
              )),
              note("Because WordPress files persist in html/, pulling a new Docker image does not necessarily update WordPress core files. Update WordPress core, themes, and plugins through the dashboard as appropriate. Plan MariaDB updates separately, test database compatibility, and avoid unattended major upgrades.")
            ]
          },
          {
            title: "Management commands",
            subtitle: "Common commands to run from the project folder",
            blocks: [
              para("Run these from [[PROJECT_PATH]]. Each command can be copied on its own."),
              table(["Action", "Command"], [
                ["Start", "docker compose up -d"],
                ["Stop WordPress project", "docker compose stop"],
                ["Restart website", "docker compose restart wordpress"],
                ["Status", "docker compose ps"],
                ["Logs", "docker compose logs -f --tail=100"],
                ["Database logs", "docker compose logs mariadb"],
                ["Resource usage", "docker stats"],
                ["Disk usage", "docker system df"],
                ["Remove containers, retain data", "docker compose down"]
              ], 1),
              note("Never run docker compose down -v unless you intentionally want to delete the MariaDB volume. Avoid broad Docker prune operations on this shared server.", "danger")
            ]
          },
          {
            title: "Troubleshooting",
            subtitle: "Check these common causes before changing the setup",
            blocks: [
              table(["Problem", "Check or solution"], [
                ["Cloudflare 502", "Check WordPress status, Cloudflared logs, both containers on [[PROXY_NETWORK]], and the route URL http://[[WORDPRESS_CONTAINER]]:80."],
                ["Database connection error", "Check docker compose logs mariadb, database health, and matching database credentials. Do not delete the database volume."],
                ["Too many redirects", "Confirm WP_URL is HTTPS and the proxy sends X-Forwarded-Proto: https; then check the generated wp-config.php."],
                ["Upload too large", "Check PHP settings and Cloudflare request limits."],
                ["Cannot edit files", "Inspect ownership and permissions with ls -la html; use controlled permissions, not 777."],
                ["Server slow", "Check docker stats, free -h, and df -h; CourseCraft and WordPress share server resources."],
                ["CourseCraft unavailable", "Check the existing tunnel routes and original networks. Do not change or remove CourseCraft containers."]
              ])
            ]
          },
          {
            title: "Final checklist",
            subtitle: "Confirm the install and recovery basics",
            blocks: [
              list([
                "CourseCraft still works.",
                "WordPress works over HTTPS.",
                "MariaDB is healthy and has no published ports.",
                "The Cloudflared network connection is persistent in deployment configuration.",
                "WordPress files are accessible under [[PROJECT_PATH]]/html.",
                "The administrator password is strong; WordPress core, themes, and plugins are maintained.",
                "The backup has been tested and an off-server copy exists."
              ]),
                note("This is a deployment guide, not a completed server installation. The actual server, tunnel configuration, DNS ownership, image availability, and runtime commands have not been tested. The example hostname and database storage method can be changed before installation."),
                { type: "references", title: "Official references", items: [
                ["WordPress Docker image", "https://hub.docker.com/_/wordpress"],
                ["MariaDB Docker image", "https://hub.docker.com/_/mariadb"],
                ["Docker bind mounts", "https://docs.docker.com/engine/storage/bind-mounts/"],
                ["Docker WordPress guide", "https://www.docker.com/blog/how-to-dockerize-wordpress/"],
                ["Cloudflare Tunnel documentation", "https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/"]
              ] }
            ]
          }
        ]
      };

wordpressTask.category = "Ubuntu server";
wordpressTask.icon = "W";
wordpressTask.description = "Set up WordPress with Docker Compose alongside an existing app, then manage, back up, and troubleshoot the site.";
wordpressTask.guideHeading = "Installation guide";
wordpressTask.settingsHint = "Enter one folder name. Webdoc generates the related project, container, network, volume, and website values. The remaining configuration keeps the defaults listed below.";
wordpressTask.sourceNotice = "This guide is based on the attached example and describes commands for your server. Check your actual Docker, Cloudflare Tunnel, DNS, and application setup before running anything. The example assumes an existing CourseCraft service and must not replace its routes or networks.";
wordpressTask.tags = ["Ubuntu", "Docker Compose", "WordPress + MariaDB"];
wordpressTask.defaults = {
  folderName: "wordpress-portfolio"
};
wordpressTask.variables = [
  { key: "folderName", token: "FOLDER_NAME", label: "Folder name", priority: "recommended", validation: "folderName", maxLength: 54, hint: "Use lowercase letters, numbers, and hyphens. A wordpress- prefix is removed when creating the site subdomain.", help: "Use lowercase letters and numbers with hyphens between words, such as wordpress-portfolio." }
];
wordpressTask.deriveTokens = (values) => ({
  PROJECT_PATH: `/opt/${values.folderName}`,
  COMPOSE_PROJECT: values.folderName,
  WORDPRESS_CONTAINER: `${values.folderName}-app`,
  DATABASE_CONTAINER: `${values.folderName}-db`,
  DATABASE_VOLUME: `${values.folderName}_mariadb_data`,
  PRIVATE_NETWORK: `${values.folderName}_wordpress-private`,
  PROXY_NETWORK: "web-proxy",
  SITE_HOST: `${values.folderName.replace(/^wordpress-/, "") || values.folderName}.sothearak.online`,
  SITE_URL: `https://${values.folderName.replace(/^wordpress-/, "") || values.folderName}.sothearak.online`,
  SUBDOMAIN: values.folderName.replace(/^wordpress-/, "") || values.folderName,
  DOMAIN: "sothearak.online",
  CLOUDFLARE_SERVICE_URL: `http://${values.folderName}-app:80`
});
wordpressTask.generatedFields = [
  { label: "Project folder", token: "PROJECT_PATH" },
  { label: "Docker project name", token: "COMPOSE_PROJECT" },
  { label: "WordPress container name", token: "WORDPRESS_CONTAINER" },
  { label: "MariaDB container name", token: "DATABASE_CONTAINER" },
  { label: "Database volume", token: "DATABASE_VOLUME" },
  { label: "Private network", token: "PRIVATE_NETWORK" },
  { label: "Website URL", token: "SITE_URL" },
  { label: "Cloudflare service URL", token: "CLOUDFLARE_SERVICE_URL" },
  { label: "Database password", value: "Automatically generated on the server when .env is created" },
  { label: "Database root password", value: "Automatically generated on the server when .env is created" }
];
wordpressTask.fixedFields = [
  ["WordPress service name", "wordpress"],
  ["MariaDB service name", "mariadb"],
  ["Database name", "wordpress"],
  ["Database username", "wordpress"],
  ["Database host", "mariadb:3306"],
  ["Proxy network", "web-proxy"],
  ["WordPress image", "wordpress:php8.3-apache"],
  ["MariaDB image", "mariadb:11.4"],
  ["WordPress port", "80"],
  ["PHP configuration", "config/php.ini"],
  ["WordPress files", "./html"],
  ["Backup folder", "./backups"]
];
// TASK: coursecraft-docker-ubuntu
const coursecraftTask = {
  id: "coursecraft-docker-ubuntu",
  title: "Deploy CourseCraft on Ubuntu with Docker",
  steps: [
    {
      title: "Architecture and prerequisites",
      subtitle: "Understand the current private-IP deployment",
      blocks: [
        para("The current deployment is a private-IP Ubuntu VPS reached by Cloudflare Tunnel. The tunnel routes public HTTPS traffic to the Next.js app inside Docker. MongoDB stays on the internal Compose network; an optional localhost-only port mapping is used for Compass over SSH."),
        diagram(code(
          "Public visitor → Cloudflare HTTPS → Cloudflare Tunnel",
          "                                │",
          "                                ▼",
          "                    cloudflared → http://app:3000",
          "                                │",
          "                                ▼",
          "                    [[PROJECT_NAME]] / Next.js",
          "                                │ mongodb://mongo:27017",
          "                                ▼",
          "                MongoDB replica set rs0",
          "                ├── named volume: mongodb_data",
          "                └── host uploads: [[UPLOAD_PATH]]"
        )),
        table(["Purpose", "Value"], [
          ["Website", "[[SITE_URL]]"],
          ["Project root", "[[PROJECT_ROOT]]"],
          ["App checkout", "[[APP_PATH]]"],
          ["Persistent media", "[[UPLOAD_PATH]]"]
        ]),
        note("This guide assumes the existing private-IP and Cloudflare Tunnel setup. It does not require a public VPS IP, inbound port forwarding, Nginx, Certbot, or Caddy. Verify the live server, repository, database, and tunnel before making changes. The attached PDF contained credentials and private SSH details; none are included here.", "danger"),
        note("The project name and Next.js folder are editable. The folder name also determines the Compose project and MongoDB volume identity. Keep its default value next-course-craft when continuing the existing deployment; changing it makes Compose use a differently named volume unless you explicitly preserve or migrate the current data.", "danger")
      ]
    },
    {
      title: "Check Ubuntu and Docker",
      subtitle: "Skip installation if Docker Compose already works",
      blocks: [
        command("Check Docker and Compose", "Shell", code(
          "sudo docker --version",
          "sudo docker compose version",
          "sudo docker ps"
        )),
        para("If Docker and Compose are not installed, install prerequisites and configure Docker's official Ubuntu APT repository."),
        command("Install prerequisites and configure Docker's signed APT source", "Shell", code(
          "sudo apt update",
          "sudo apt upgrade -y",
          "sudo apt install -y git curl ca-certificates openssl",
          "sudo install -m 0755 -d /etc/apt/keyrings",
          "sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg \\",
          "  -o /etc/apt/keyrings/docker.asc",
          "sudo chmod a+r /etc/apt/keyrings/docker.asc",
          "sudo tee /etc/apt/sources.list.d/docker.sources > /dev/null <<EOF_DOCKER",
          "Types: deb",
          "URIs: https://download.docker.com/linux/ubuntu",
          "Suites: $(. /etc/os-release && echo \"${UBUNTU_CODENAME:-$VERSION_CODENAME}\")",
          "Components: stable",
          "Architectures: $(dpkg --print-architecture)",
          "Signed-By: /etc/apt/keyrings/docker.asc",
          "EOF_DOCKER",
          "sudo apt update",
          "apt-cache policy docker-ce"
        )),
        command("Install Docker Engine and enable it", "Shell", code(
          "sudo apt install -y docker-ce docker-ce-cli containerd.io \\",
          "  docker-buildx-plugin docker-compose-plugin",
          "sudo systemctl enable --now docker",
          "sudo docker --version",
          "sudo docker compose version"
        )),
        note("If docker-ce has no candidate, fix the repository configuration instead of bypassing signature errors. The examples use sudo docker; membership in the docker group grants root-equivalent access.", "danger")
      ]
    },
    {
      title: "Create the project directory and checkout",
      subtitle: "Choose the Next.js project folder",
      blocks: [
        command("Create the project root", "Shell", code(
          "sudo mkdir -p \"[[PROJECT_ROOT]]\"",
          "sudo chown \"$USER\":\"$(id -gn)\" \"[[PROJECT_ROOT]]\"",
          "cd \"[[PROJECT_ROOT]]\""
        )),
        para("For a new checkout only, clone the repository into the Next.js project folder shown below. For an existing checkout, keep the current folder name and change to that directory without cloning again."),
        command("Clone a new checkout", "Shell", code(
          "git clone \"https://github.com/[[GITHUB_REPOSITORY]].git\" [[NEXTJS_PROJECT_NAME]]",
          "cd \"[[APP_PATH]]\""
        )),
        command("Use an existing checkout", "Shell", code("cd \"[[APP_PATH]]\"")),
        command("Expected path layout", "Text", code(
          "[[PROJECT_ROOT]]/",
          "├── mongo-keyfile                 # create once; never commit",
          "└── [[NEXTJS_PROJECT_NAME]]/",
          "    ├── Dockerfile",
          "    ├── compose.yaml",
          "    ├── .env",
          "    ├── .env.production",
          "    ├── app/",
          "    └── public/",
          "[[DATA_ROOT]]/uploads/           # persistent host media"
        )),
        note("Compose normally derives its project identity from the checkout folder. With the default next-course-craft folder, the MongoDB volume is next-course-craft_mongodb_data. Changing the folder changes that identity and volume name; preserve the current folder or deliberately migrate/reuse the existing volume before applying a rename.", "danger")
      ]
    },
    {
      title: "Prepare the Docker build files",
      subtitle: "Check the build workflow before replacing existing files",
      blocks: [
        note("The source Dockerfile expects a build:export script and a Next.js standalone output. If the current Dockerfile already works, do not replace it unnecessarily."),
        command("Check the project export script", "Shell", code(
          "cd \"[[APP_PATH]]\"",
          "node -p \"require('./package.json').scripts['build:export']\""
        )),
        command("Dockerfile: standalone Next.js build", "Dockerfile", code(
          "# syntax=docker/dockerfile:1.7",
          "ARG NODE_VERSION=24.13.0-slim",
          "FROM node:${NODE_VERSION} AS dependencies",
          "WORKDIR /app",
          "COPY package.json yarn.lock* package-lock.json* pnpm-lock.yaml* pnpm-workspace.yaml* .npmrc* ./",
          "RUN --mount=type=cache,target=/root/.npm \\",
          "    --mount=type=cache,target=/usr/local/share/.cache/yarn \\",
          "    --mount=type=cache,target=/root/.local/share/pnpm/store \\",
          "    if [ -f package-lock.json ]; then \\",
          "      npm ci --include=dev --no-audit --no-fund; \\",
          "    elif [ -f yarn.lock ]; then \\",
          "      corepack enable yarn && yarn install --frozen-lockfile --production=false; \\",
          "    elif [ -f pnpm-lock.yaml ]; then \\",
          "      corepack enable pnpm && pnpm install --frozen-lockfile --prod=false; \\",
          "    else echo 'No lockfile found' && exit 1; fi",
          "FROM node:${NODE_VERSION} AS builder",
          "WORKDIR /app",
          "COPY --from=dependencies /app/node_modules ./node_modules",
          "COPY . .",
          "ENV NEXT_TELEMETRY_DISABLED=1",
          "RUN --mount=type=secret,id=coursecraft_env,target=/app/.env.production,required=true \\",
          "    if [ -f package-lock.json ]; then npm run build:export && npm run build -- --webpack; \\",
          "    elif [ -f yarn.lock ]; then corepack enable yarn && yarn build:export && yarn build; \\",
          "    elif [ -f pnpm-lock.yaml ]; then corepack enable pnpm && pnpm build:export && pnpm build; \\",
          "    else echo 'No lockfile found' && exit 1; fi",
          "FROM node:${NODE_VERSION} AS runner",
          "WORKDIR /app",
          "ENV NODE_ENV=production",
          "ENV PORT=3000",
          "ENV HOSTNAME=0.0.0.0",
          "ENV NEXT_TELEMETRY_DISABLED=1",
          "COPY --from=builder --chown=node:node /app/public ./public",
          "RUN mkdir -p .next && chown node:node .next",
          "COPY --from=builder --chown=node:node /app/.next/standalone ./",
          "COPY --from=builder --chown=node:node /app/.next/static ./.next/static",
          "USER node",
          "EXPOSE 3000",
          "CMD [\"node\", \"server.js\"]"
        )),
        command("Add these exclusions to .dockerignore", "Gitignore", code(
          "node_modules",
          ".pnpm-store",
          ".next",
          "out",
          "dist",
          "build",
          ".vercel",
          "coverage",
          "__tests__",
          "__mocks__",
          "cypress",
          "playwright-report",
          "test-results",
          ".vitest",
          ".git",
          ".vscode",
          ".idea",
          "*.log",
          ".env",
          ".env.*",
          "*.pem",
          "mongo-keyfile",
          "backups/",
          "Dockerfile*",
          "compose.yaml",
          "compose.yml",
          "docker-compose*.yml",
          "docker-compose*.yaml",
          ".dockerignore",
          ".github",
          ".cache",
          ".turbo",
          "*.tsbuildinfo",
          ".DS_Store"
        )),
        command("Preserve existing next.config.ts options and include standalone output", "TypeScript", code(
          "import type { NextConfig } from \"next\";",
          "const nextConfig: NextConfig = {",
          "  output: \"standalone\",",
          "  // Preserve the project's existing settings here.",
          "};",
          "export default nextConfig;"
        )),
        note("The .env.production file is excluded from the Docker build context and mounted as a BuildKit secret. Do not print secrets or bake them into client bundles. NEXT_PUBLIC_ variables are public.")
      ]
    },
    {
      title: "Configure environment files",
      subtitle: "Keep Compose credentials separate from Next.js settings",
      blocks: [
        para(".env is read by Compose for interpolation. .env.production is loaded by the app and provided as the Docker build secret."),
        command("Create or edit .env", "Shell", code(
          "cd \"[[APP_PATH]]\"",
          "nano .env"
        )),
        command("Safe .env template — replace placeholders on the server", "dotenv", code(
          "MONGO_USER=YOUR_EXISTING_MONGO_USERNAME",
          "MONGO_PASSWORD=YOUR_EXISTING_MONGO_PASSWORD",
          "TUNNEL_TOKEN=YOUR_CLOUDFLARE_TUNNEL_CONNECTOR_TOKEN"
        )),
        command("Generate a new MongoDB password only for a new database", "Shell", code("openssl rand -hex 32")),
        note("For an existing database, keep its working username and password. Changing .env values does not reset MongoDB accounts. Percent-encode URI-reserved characters in credentials used in a MongoDB URI. TUNNEL_TOKEN is the connector token, not a Cloudflare API token.", "danger"),
        command("Create or edit .env.production", "Shell", code("nano .env.production")),
        command("Safe .env.production template", "dotenv", code(
          "# Auth.js — keep exactly one definition of each URL",
          "AUTH_URL=[[SITE_URL]]",
          "NEXTAUTH_URL=[[SITE_URL]]",
          "AUTH_TRUST_HOST=true",
          "AUTH_SECRET=REPLACE_WITH_YOUR_EXISTING_SECRET",
          "# OAuth providers — keep only those enabled in the application",
          "AUTH_GOOGLE_ID=YOUR_GOOGLE_CLIENT_ID",
          "AUTH_GOOGLE_SECRET=YOUR_GOOGLE_CLIENT_SECRET",
          "AUTH_GITHUB_ID=YOUR_GITHUB_CLIENT_ID",
          "AUTH_GITHUB_SECRET=YOUR_GITHUB_CLIENT_SECRET",
          "# Bootstrap values — leave blank during normal use",
          "ADMIN_MAINTENANCE_ACTOR_ID=",
          "BOOTSTRAP_SUPER_ADMIN_USER_ID=",
          "# Local media",
          "MEDIA_LOCAL_DIRECTORY=[[UPLOAD_PATH]]",
          "MEDIA_LOCAL_ROOT=[[DATA_ROOT]]",
          "# Optional S3 integration",
          "AWS_REGION=YOUR_AWS_REGION",
          "AWS_S3_BUCKET=YOUR_BUCKET",
          "AWS_ACCESS_KEY_ID=YOUR_S3_ACCESS_KEY",
          "AWS_SECRET_ACCESS_KEY=YOUR_S3_SECRET_KEY",
          "# Optional [[PROJECT_NAME]] AI integration",
          "OPENAI_API_KEY=YOUR_OPENAI_API_KEY",
          "OPENAI_TEXT_MODEL=YOUR_VERIFIED_MODEL_ID",
          "OPENAI_IMAGE_MODEL=YOUR_VERIFIED_IMAGE_MODEL_ID"
        )),
        command("Protect env files and check URL entries without printing secrets", "Shell", code(
          "chmod 600 .env .env.production",
          "grep -nE '^(AUTH_URL|NEXTAUTH_URL|AUTH_TRUST_HOST)=' .env.production"
        )),
        note("Do not regenerate an existing AUTH_SECRET without considering active sessions. For a new install, generate a secret on the server. Do not add a competing MONGODB_URI to .env.production; Compose supplies it.", "danger"),
        command("Add secret and backup exclusions to .gitignore", "Gitignore", code(
          "/.env",
          "/.env.*",
          "!/example.env",
          "/mongo-keyfile",
          "/backups/"
        ))
      ]
    },
    {
      title: "Create the MongoDB keyfile and upload directory",
      subtitle: "Keep database and media data outside the app image",
      blocks: [
        command("Create a MongoDB replica-set keyfile once", "Shell", code(
          "sudo mkdir -p \"[[PROJECT_ROOT]]\"",
          "if ! sudo test -f \"[[KEYFILE_PATH]]\"; then",
          "  openssl rand -base64 756 | sudo tee \"[[KEYFILE_PATH]]\" > /dev/null",
          "fi",
          "sudo chown 999:999 \"[[KEYFILE_PATH]]\"",
          "sudo chmod 400 \"[[KEYFILE_PATH]]\"",
          "sudo ls -l \"[[KEYFILE_PATH]]\""
        )),
        note("Confirm UID 999 is appropriate for the selected MongoDB image. Do not regenerate an in-use keyfile, erase the MongoDB volume, or change MongoDB versions without a backup and tested upgrade path.", "danger"),
        command("Prepare persistent uploaded media", "Shell", code(
          "sudo mkdir -p \"[[UPLOAD_PATH]]\"",
          "sudo chown -R 1000:1000 \"[[UPLOAD_PATH]]\"",
          "sudo chmod 750 \"[[UPLOAD_PATH]]\"",
          "sudo ls -ld \"[[UPLOAD_PATH]]\""
        )),
        command("Check the actual app user and media environment", "Shell", code(
          "sudo docker compose exec app id",
          "sudo docker compose exec app printenv MEDIA_LOCAL_DIRECTORY"
        )),
        note("The example assumes the app runs as node with UID 1000. If uploads fail, inspect the actual app user before changing ownership.")
      ]
    },
    {
      title: "Create the private Docker Compose configuration",
      subtitle: "Define the app, MongoDB replica set, tunnel, and build secret",
      blocks: [
        command("Open compose.yaml", "Shell", code("cd \"[[APP_PATH]]\" && nano compose.yaml")),
        command("Compose configuration for the private-IP deployment", "YAML", code(
          "services:",
          "  app:",
          "    build:",
          "      context: .",
          "      secrets:",
          "        - coursecraft_env",
          "    restart: unless-stopped",
          "    env_file:",
          "      - .env.production",
          "    environment:",
          "      MONGODB_URI: \"mongodb://${MONGO_USER:?MONGO_USER required}:${MONGO_PASSWORD:?MONGO_PASSWORD required}@mongo:27017/coursecraft?authSource=admin&replicaSet=rs0\"",
          "    volumes:",
          "      - [[UPLOAD_PATH]]:[[UPLOAD_PATH]]",
          "    depends_on:",
          "      mongo:",
          "        condition: service_healthy",
          "    expose:",
          "      - \"3000\"",
          "  mongo:",
          "    image: mongo:8.2.7",
          "    restart: unless-stopped",
          "    # Optional: keep only for Compass over an SSH tunnel.",
          "    ports:",
          "      - \"127.0.0.1:27017:27017\"",
          "    command:",
          "      - mongod",
          "      - --replSet",
          "      - rs0",
          "      - --bind_ip_all",
          "      - --keyFile",
          "      - /etc/mongo-keyfile",
          "    environment:",
          "      MONGO_INITDB_ROOT_USERNAME: ${MONGO_USER:?MONGO_USER required}",
          "      MONGO_INITDB_ROOT_PASSWORD: ${MONGO_PASSWORD:?MONGO_PASSWORD required}",
          "    volumes:",
          "      - mongodb_data:/data/db",
          "      - [[KEYFILE_PATH]]:/etc/mongo-keyfile:ro",
          "    healthcheck:",
          "      test:",
          "        - CMD-SHELL",
          "        - >-",
          "          mongosh --quiet",
          "          --username \"$$MONGO_INITDB_ROOT_USERNAME\"",
          "          --password \"$$MONGO_INITDB_ROOT_PASSWORD\"",
          "          --authenticationDatabase admin",
          "          --eval \"db.adminCommand({ping:1}).ok\" | grep -q 1",
          "      interval: 15s",
          "      timeout: 10s",
          "      retries: 10",
          "      start_period: 30s",
          "  cloudflared:",
          "    image: cloudflare/cloudflared:latest",
          "    restart: unless-stopped",
          "    command: tunnel --no-autoupdate run",
          "    environment:",
          "      TUNNEL_TOKEN: ${TUNNEL_TOKEN:?TUNNEL_TOKEN required}",
          "    depends_on:",
          "      - app",
          "volumes:",
          "  mongodb_data:",
          "secrets:",
          "  coursecraft_env:",
          "    file: ./.env.production"
        )),
        note("The app is exposed only inside Docker on port 3000. The optional MongoDB mapping binds to Ubuntu localhost only. Compose uses the project identity derived from the folder name and combines it with mongodb_data for the volume name. Never run docker compose down -v on live data.", "danger"),
        note("The Cloudflared image uses the latest tag in the source. Review image updates deliberately and keep the current tunnel token private.")
      ]
    },
    {
      title: "Initialize MongoDB replica set",
      subtitle: "Run this only for a new MongoDB volume",
      blocks: [
        command("Start MongoDB and check its logs", "Shell", code(
          "cd \"[[APP_PATH]]\"",
          "sudo docker compose config -q",
          "sudo docker compose up -d mongo",
          "sudo docker compose logs --tail=100 mongo"
        )),
        command("Open mongosh using the existing admin credential", "Shell", code(
          "sudo docker compose exec mongo mongosh \\",
          "  -u YOUR_EXISTING_MONGO_USERNAME \\",
          "  --authenticationDatabase admin -p"
        )),
        para("The following commands run inside mongosh, not the Ubuntu shell."),
        command("Check status; initialize only when it reports NotYetInitialized", "JavaScript", code(
          "rs.status()",
          "rs.initiate({",
          "  _id: \"rs0\",",
          "  members: [{ _id: 0, host: \"mongo:27017\" }]",
          "})",
          "rs.status()",
          "db.hello() // Look for isWritablePrimary: true",
          "use coursecraft",
          "show collections",
          "db.runCommand({ ping: 1 })",
          "exit"
        )),
        note("If rs.status() shows rs0 [direct: primary], initialization is already complete. Do not run rs.initiate() again.", "danger"),
        command("Verify app-to-MongoDB authentication", "Shell", code(
          "sudo docker compose exec app node -e '",
          "const { MongoClient } = require(\"mongodb\");",
          "(async () => {",
          "  const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });",
          "  try {",
          "    await client.connect();",
          "    await client.db(\"admin\").command({ ping: 1 });",
          "    console.log(\"MongoDB authentication successful\");",
          "  } catch (error) {",
          "    console.error(error.name + \": \" + error.message);",
          "    process.exitCode = 1;",
          "  } finally { await client.close(); }",
          "})();",
          "'"
        )),
        note("Promote a super-admin only through a verified application bootstrap procedure and confirmed role schema. Do not blindly edit user records from old notes.")
      ]
    },
    {
      title: "Configure Cloudflare Tunnel",
      subtitle: "Publish the app service through the existing tunnel",
      blocks: [
        list([
          "Open Cloudflare Zero Trust and select Networks → Tunnels.",
          "Create or select the Cloudflare tunnel for [[PROJECT_NAME]].",
          "Choose Add connector and Docker.",
          "Copy only the connector token into TUNNEL_TOKEN in .env; do not copy the docker run command.",
          "Add a Published application route using the values below."
        ], true),
        table(["Setting", "Value"], [
          ["Hostname", "[[SITE_HOST]]"],
          ["Service type", "HTTP"],
          ["Service URL", "http://app:3000"]
        ]),
        note("The service URL must include http://. app is the Docker service hostname; localhost:3000 inside the Cloudflared container is not the Next.js app. Cloudflare should create the tunnel DNS record. Do not publish an A record for the private VPS IP."),
        note("If DNS has a conflicting record, correct the Cloudflare DNS route. No origin TLS certificate is required for the current tunnel-to-HTTP setup.")
      ]
    },
    {
      title: "Deploy and verify",
      subtitle: "Start services in order and check the public app",
      blocks: [
        command("Validate Compose and start services", "Shell", code(
          "cd \"[[APP_PATH]]\"",
          "sudo docker compose config -q",
          "sudo docker compose up -d mongo",
          "# For a new database only, initialize rs0 in the previous step.",
          "sudo docker compose up -d --build app cloudflared",
          "sudo docker compose ps -a"
        )),
        table(["Service", "Expected state"], [
          ["mongo", "Up (healthy); replica set is PRIMARY"],
          ["app", "Up; Next.js ready and responding"],
          ["cloudflared", "Up; tunnel connections registered"]
        ]),
        command("Inspect logs and media configuration", "Shell", code(
          "sudo docker compose logs --tail=50 app",
          "sudo docker compose logs --tail=50 mongo",
          "sudo docker compose logs --tail=50 cloudflared",
          "sudo docker compose exec app printenv MEDIA_LOCAL_DIRECTORY"
        )),
        command("Check public HTTPS response", "Shell", code("curl -I \"[[SITE_URL]]\"")),
        note("A 200 response or the app's expected login redirect (307) is acceptable. Healthy tunnel logs contain Registered tunnel connection. If DNS does not resolve, check the published hostname route and Cloudflare tunnel DNS record."),
        command("Compare local app timing with public timing", "Shell", code(
          "sudo docker compose exec app node -e '",
          "const start = performance.now();",
          "fetch(\"http://127.0.0.1:3000/login\")",
          "  .then(async (response) => {",
          "    await response.arrayBuffer();",
          "    console.log(response.status, Math.round(performance.now() - start) + \" ms\");",
          "  })",
          "  .catch(console.error);",
          "'",
          "curl -o /dev/null -sS -w 'DNS=%{time_namelookup}s TTFB=%{time_starttransfer}s Total=%{time_total}s\\n' \\",
          "  \"[[SITE_URL]]/login\""
        )),
        note("Compare repeated measurements. A slower public response does not by itself prove Cloudflare is the cause.")
      ]
    },
    {
      title: "Configure authentication and Google OAuth",
      subtitle: "Match Auth.js URLs to the public HTTPS hostname",
      blocks: [
        para("Keep valid Auth.js secrets and provider credentials in .env.production. Configure these URLs only if Google OAuth is enabled in the application."),
        table(["Google Console setting", "Value"], [
          ["Authorized JavaScript origin", "[[SITE_URL]]"],
          ["Authorized redirect URI", "[[GOOGLE_CALLBACK]]"]
        ]),
        command("Check auth URL definitions without printing secrets", "Shell", code(
          "cd \"[[APP_PATH]]\"",
          "grep -nE '^(AUTH_URL|NEXTAUTH_URL|AUTH_TRUST_HOST)=' .env.production"
        )),
        command("Recreate app after runtime environment changes", "Shell", code(
          "sudo docker compose up -d --no-deps --force-recreate app"
        )),
        note("If a value is embedded during the Next.js build, rebuild the app instead of only restarting it. A normal restart does not reload changed environment files. Keep exactly one AUTH_URL and NEXTAUTH_URL entry.")
      ]
    },
    {
      title: "Connect MongoDB Compass over SSH",
      subtitle: "Optional local-only database access",
      blocks: [
        para("The optional Compose port mapping binds MongoDB to Ubuntu localhost only. It is not a public listener."),
        command("Check the localhost-only mapping on Ubuntu", "Shell", code(
          "sudo docker compose ps mongo",
          "sudo ss -lntp | grep 27017"
        )),
        command("Create an SSH tunnel from a machine with VPN access", "Shell", code(
          "ssh -N -L 27018:127.0.0.1:27017 YOUR_SSH_USER@YOUR_VPN_SERVER"
        )),
        para("In MongoDB Compass, connect to the local forwarded port and enter real credentials using Compass authentication controls."),
        command("Compass connection URI", "Text", code(
          "mongodb://127.0.0.1:27018/coursecraft?authSource=admin&directConnection=true"
        )),
        note("directConnection=true avoids Compass trying to resolve Docker's internal hostname mongo from your workstation. If the MongoDB port mapping was removed from Compose, this SSH route will not work.")
      ]
    },
    {
      title: "Update and manage services",
      subtitle: "Routine commands from the app checkout",
      blocks: [
        para("Run these from [[APP_PATH]]. Keep the current branch name and Compose project identity."),
        table(["Task", "Command"], [
          ["Containers", "sudo docker compose ps -a"],
          ["Live resources", "sudo docker stats"],
          ["Next.js logs", "sudo docker compose logs -f app"],
          ["MongoDB logs", "sudo docker compose logs --tail=100 mongo"],
          ["Tunnel logs", "sudo docker compose logs --tail=100 cloudflared"],
          ["Validate Compose", "sudo docker compose config -q"],
          ["Restart app with same environment", "sudo docker compose restart app"],
          ["Reload changed app environment", "sudo docker compose up -d --no-deps --force-recreate app"],
          ["Rebuild app", "sudo docker compose up -d --build app"],
          ["Recreate tunnel after token change", "sudo docker compose up -d --force-recreate cloudflared"],
          ["Check disk", "df -h"],
          ["Check memory", "free -h"],
          ["Check public site", "curl -I [[SITE_URL]]"]
        ], 1),
        command("Deploy the current GitHub branch", "Shell", code(
          "cd \"[[APP_PATH]]\"",
          "git status",
          "git pull origin main",
          "sudo docker compose up -d --build app",
          "sudo docker compose ps",
          "sudo docker compose logs --tail=50 app"
        )),
        note("Use the actual branch name if it is not main. git pull alone does not update an already-running image."),
        command("Open the database shell when needed", "Shell", code(
          "cd \"[[APP_PATH]]\"",
          "sudo docker compose exec mongo mongosh \\",
          "  -u YOUR_EXISTING_MONGO_USERNAME --authenticationDatabase admin -p"
        )),
        command("Useful mongosh checks", "JavaScript", code(
          "rs.status()",
          "use coursecraft",
          "db.stats(1024*1024)",
          "db.serverStatus().connections"
        ))
      ]
    },
    {
      title: "Back up MongoDB and uploaded media",
      subtitle: "Store copies off the VPS and rehearse recovery",
      blocks: [
        para("MongoDB and uploaded media need separate backups. Store encrypted copies somewhere other than the VPS."),
        command("Check whether mongodump is available", "Shell", code(
          "cd \"[[APP_PATH]]\"",
          "sudo docker compose exec mongo sh -c 'command -v mongodump'"
        )),
        command("Create a compressed database archive", "Shell", code(
          "cd \"[[APP_PATH]]\"",
          "umask 077",
          "sudo docker compose exec -T mongo sh -c \\",
          "  'mongodump --username \"$MONGO_INITDB_ROOT_USERNAME\" \\",
          "    --password \"$MONGO_INITDB_ROOT_PASSWORD\" \\",
          "    --authenticationDatabase admin --db coursecraft --archive --gzip' \\",
          "  > mongodb-backup.gz"
        )),
        command("Back up and inspect persistent media", "Shell", code(
          "sudo tar -czf uploads-backup.tar.gz -C \"[[DATA_ROOT]]\" uploads",
          "ls -lh mongodb-backup.gz uploads-backup.tar.gz",
          "tar -tzf uploads-backup.tar.gz | head"
        )),
        note("If mongodump is absent, install or use compatible MongoDB Database Tools; do not claim the database is backed up until a dump succeeds. Test restoration in an isolated environment. Never restore over production without a recovery plan.", "danger")
      ]
    },
    {
      title: "Troubleshoot common failures",
      subtitle: "Check state and configuration before destructive changes",
      blocks: [
        table(["Symptom", "Check or action"], [
          ["unknown shorthand flag: 'd'", "Use sudo docker compose up -d --build, not docker compose -d --build."],
          ["secret coursecraft_env not found", "Define app.build.secrets and top-level secrets.coursecraft_env."],
          ["Compose YAML invalid", "Check indentation and run sudo docker compose config -q from the app checkout."],
          ["MongoDB URI contains empty userinfo", "Check MONGO_USER and MONGO_PASSWORD in .env; avoid --env-file .env.production for this setup."],
          ["MongoDB authentication fails", "Existing DB credentials may differ from .env. Changing .env does not update existing database accounts."],
          ["MongoDB unhealthy", "Inspect Mongo logs, keyfile owner and permissions, and healthcheck output."],
          ["NotYetInitialized", "Initialize rs0 once, then verify PRIMARY."],
          ["AlreadyInitialized", "Replica set is already configured; do not initialize again."],
          ["Provided Tunnel token is not valid", "Use the tunnel connector token, not a Cloudflare DNS API token."],
          ["Cloudflared exec sh not found", "The minimal image may not include sh; inspect Docker logs instead."],
          ["Tunnel connects but site fails DNS", "Check the Published application hostname and proxied tunnel DNS record."],
          ["Cloudflare 502", "Verify route http://app:3000, app health, and the shared Compose network."],
          ["OAuth redirect_uri_mismatch", "Match the exact public HTTPS redirect URI in the provider console."],
          ["Auth redirects to an old host", "Remove duplicate or old auth URL variables, then recreate or rebuild the app as required."],
          ["Uploads EACCES", "Check actual app UID, bind-mount ownership, and MEDIA_LOCAL_DIRECTORY."],
          ["Compass SSH timeout", "Check VPN/SSH access and localhost MongoDB port mapping."],
          ["Changes invisible after git pull", "Rebuild the app image with Compose."],
          ["No Compose file found", "Change to [[APP_PATH]] first."],
          ["Large video uploads fail", "Account for Cloudflare request-size limits; larger uploads may need chunked or direct object-storage design."]
        ])
      ]
    },
    {
      title: "Optional: prepare a public-IP Nginx deployment",
      subtitle: "Use only after the VPS has a real public route",
      blocks: [
        note("This is a future migration path, not required for the current private-IP tunnel deployment. Keep the tunnel until the new public-IP path is tested. Do not request an HTTP-01 certificate until public DNS points to the VPS and inbound TCP 80 is reachable.", "danger"),
        para("Add Nginx and Certbot to the existing Compose file without replacing app, mongo, mongodb_data, or the build secret."),
        command("Optional Nginx and Certbot service additions", "YAML", code(
          "  nginx:",
          "    image: nginx:stable-alpine",
          "    restart: unless-stopped",
          "    ports:",
          "      - \"80:80\"",
          "      - \"443:443\"",
          "    volumes:",
          "      - ./nginx/conf.d:/etc/nginx/conf.d:ro",
          "      - certbot_www:/var/www/certbot:ro",
          "      - certbot_certs:/etc/letsencrypt:ro",
          "    depends_on:",
          "      - app",
          "  certbot:",
          "    image: certbot/certbot:latest",
          "    profiles: [tools]",
          "    volumes:",
          "      - certbot_www:/var/www/certbot",
          "      - certbot_certs:/etc/letsencrypt",
          "# Add these under the existing top-level volumes, preserving mongodb_data:",
          "  certbot_www:",
          "  certbot_certs:"
        )),
        command("Create an HTTP-only Nginx config", "Shell", code(
          "mkdir -p \"[[APP_PATH]]/nginx/conf.d\"",
          "nano \"[[NGINX_CONFIG_PATH]]\""
        )),
        command("HTTP-only Nginx configuration", "Nginx", code(
          "server {",
          "    listen 80;",
          "    server_name [[SITE_HOST]];",
          "    client_max_body_size 500M;",
          "    location /.well-known/acme-challenge/ {",
          "        root /var/www/certbot;",
          "        try_files $uri =404;",
          "    }",
          "    location / {",
          "        proxy_pass http://app:3000;",
          "        proxy_http_version 1.1;",
          "        proxy_set_header Host $host;",
          "        proxy_set_header X-Real-IP $remote_addr;",
          "        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;",
          "        proxy_set_header X-Forwarded-Proto $scheme;",
          "        proxy_set_header Upgrade $http_upgrade;",
          "        proxy_set_header Connection \"upgrade\";",
          "        proxy_read_timeout 300s;",
          "    }",
          "}"
        )),
        command("Validate and start HTTP Nginx", "Shell", code(
          "cd \"[[APP_PATH]]\"",
          "sudo docker compose config -q",
          "sudo docker compose up -d nginx",
          "sudo docker compose exec nginx nginx -t",
          "curl -I -H 'Host: [[SITE_HOST]]' http://127.0.0.1"
        )),
        para("After assigning a public IP, point the domain to it and open TCP 80/443 in both provider and host firewalls. Then request a certificate."),
        command("Request an HTTP-01 certificate after DNS and port 80 work", "Shell", code(
          "cd \"[[APP_PATH]]\"",
          "sudo docker compose --profile tools run --rm certbot \\",
          "  certonly --webroot -w /var/www/certbot \\",
          "  -d [[SITE_HOST]] \\",
          "  --email YOUR_EMAIL@example.com --agree-tos --no-eff-email"
        )),
        command("Enable HTTPS only after Certbot reports real certificate files", "Nginx", code(
          "server {",
          "    listen 80;",
          "    server_name [[SITE_HOST]];",
          "    location /.well-known/acme-challenge/ {",
          "        root /var/www/certbot;",
          "        try_files $uri =404;",
          "    }",
          "    location / { return 301 https://$host$request_uri; }",
          "}",
          "server {",
          "    listen 443 ssl;",
          "    server_name [[SITE_HOST]];",
          "    ssl_certificate [[CERT_FULLCHAIN_PATH]];",
          "    ssl_certificate_key [[CERT_KEY_PATH]];",
          "    ssl_protocols TLSv1.2 TLSv1.3;",
          "    client_max_body_size 500M;",
          "    location / {",
          "        proxy_pass http://app:3000;",
          "        proxy_http_version 1.1;",
          "        proxy_set_header Host $host;",
          "        proxy_set_header X-Real-IP $remote_addr;",
          "        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;",
          "        proxy_set_header X-Forwarded-Proto $scheme;",
          "        proxy_set_header Upgrade $http_upgrade;",
          "        proxy_set_header Connection \"upgrade\";",
          "        proxy_read_timeout 300s;",
          "        proxy_send_timeout 300s;",
          "    }",
          "}"
        )),
        command("Test Nginx, reload, and prepare a renewal script", "Shell", code(
          "sudo docker compose exec nginx nginx -t",
          "sudo docker compose exec nginx nginx -s reload",
          "curl -I \"[[SITE_URL]]\"",
          "sudo nano \"[[RENEW_SCRIPT_PATH]]\""
        )),
        command("Renewal script contents", "Bash", code(
          "#!/usr/bin/env bash",
          "set -euo pipefail",
          "cd \"[[APP_PATH]]\"",
          "sudo docker compose --profile tools run --rm certbot renew",
          "sudo docker compose exec -T nginx nginx -s reload"
        )),
        command("Set permissions and schedule renewal", "Shell", code(
          "sudo chmod 700 \"[[RENEW_SCRIPT_PATH]]\"",
          "sudo crontab -e",
          "0 3 * * * [[RENEW_SCRIPT_PATH]] >> /var/log/[[PROJECT_SLUG]]-ssl.log 2>&1"
        )),
        list([
          "Test renewal with Certbot dry-run and verify Nginx reloads.",
          "Verify Nginx HTTPS independently, then migrate DNS from the tunnel route to the public IP.",
          "Check HTTPS, authentication, uploads, and API operations from outside the VPS.",
          "Only after successful cutover, stop and remove Cloudflared.",
          "Keep MongoDB and uploaded-media volumes unchanged."
        ], true),
        note("If Cloudflare proxies the public-IP route, use Full (strict) after confirming a valid origin certificate. Cloudflare request-size limits may still apply.")
      ]
    },
    {
      title: "Production checklist",
      subtitle: "Confirm data, security, and the active network path",
      blocks: [
        list([
          "MongoDB is healthy, rs0 is PRIMARY, and the app can authenticate.",
          "The existing MongoDB data volume has been retained; docker compose down -v has not been used.",
          "Persistent uploads are mounted and writable by the actual app user.",
          "For private-IP mode, Cloudflared has registered connections and its route points to http://app:3000.",
          "The public HTTPS hostname responds and OAuth redirects use the same hostname.",
          "No passwords, API tokens, tunnel tokens, or keyfiles are tracked by Git.",
          "Previously exposed credentials have been rotated.",
          "MongoDB and uploads have separate off-server backups and a restore rehearsal.",
          "Upload-size limits and local versus public response timings have been reviewed.",
          "The optional Nginx procedure is used only after the VPS has a real public route."
        ]),
        note("The guide is a deployment playbook, not a confirmation that the attached server state was inspected. Verify the actual source code, secrets, Cloudflare settings, DNS, database volume, and firewall before applying steps.")
      ]
    }
  ]
};

coursecraftTask.category = "Ubuntu server";
coursecraftTask.icon = "C";
coursecraftTask.description = "Deploy and maintain [[PROJECT_NAME]] with Next.js, MongoDB replica set, Docker Compose, and Cloudflare Tunnel.";
coursecraftTask.detailTitle = "Deploy [[PROJECT_NAME]] on Ubuntu with Docker";
coursecraftTask.guideHeading = "Deployment guide";
coursecraftTask.settingsHint = "Change the project name to update the displayed name and generate lowercase project paths and the site subdomain. The optional GitHub repository field changes the clone source. The Next.js project folder controls the checkout path, Compose identity, and MongoDB volume name; keep next-course-craft for the existing database, or deliberately migrate/reuse its volume before changing the folder. If you change the hostname, update DNS, the tunnel route, OAuth provider settings, and production configuration too.";
coursecraftTask.sourceNotice = "This guide adapts the attached deployment document. Secret values, tunnel tokens, and private SSH details have been replaced with placeholders. The current path is private-IP Ubuntu → Cloudflare Tunnel → Next.js → MongoDB; the public-IP Nginx procedure is optional and for a later migration only.";
coursecraftTask.tags = ["Ubuntu", "Docker Compose", "Next.js", "MongoDB"];
coursecraftTask.defaults = { projectName: "CourseCraft", githubRepository: "Than-sothearak/next-course-craft", nextProjectName: "next-course-craft" };
coursecraftTask.variables = [
  { key: "projectName", token: "PROJECT_NAME", label: "Project name", priority: "recommended", validation: "projectLabel", maxLength: 54, hint: "Enter the display name. Webdoc converts it to a lowercase hyphenated slug for paths and the subdomain.", help: "Use letters and numbers, with spaces or hyphens between words." },
  { key: "githubRepository", token: "GITHUB_REPOSITORY", label: "GitHub repository", priority: "optional", validation: "githubRepository", maxLength: 140, hint: "Enter owner/repository without the GitHub URL. The default is used unless you change it.", help: "Use a GitHub owner/repository value, such as example/my-project." },
  { key: "nextProjectName", token: "NEXTJS_PROJECT_NAME", label: "Next.js project folder", priority: "optional", validation: "folderName", maxLength: 54, hint: "This is the checkout folder name. It also sets the Compose project and MongoDB volume identity.", help: "Use lowercase letters, numbers, and hyphens; keep next-course-craft to use the existing MongoDB volume." }
];
coursecraftTask.deriveTokens = (values) => {
  const name = values.projectName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const nextProject = values.nextProjectName;
  const host = name + ".sothearak.online";
  const basePath = "/opt/" + name;
  const dataPath = "/data/" + name;
  const appPath = basePath + "/" + nextProject;
  return {
    PROJECT_SLUG: name,
    PROJECT_ROOT: basePath,
    APP_PATH: appPath,
    DATA_ROOT: dataPath,
    UPLOAD_PATH: dataPath + "/uploads",
    KEYFILE_PATH: basePath + "/mongo-keyfile",
    SITE_HOST: host,
    SITE_URL: "https://" + host,
    GOOGLE_CALLBACK: "https://" + host + "/api/auth/callback/google",
    NGINX_CONFIG_PATH: appPath + "/nginx/conf.d/" + name + ".conf",
    CERT_FULLCHAIN_PATH: "/etc/letsencrypt/live/" + host + "/fullchain.pem",
    CERT_KEY_PATH: "/etc/letsencrypt/live/" + host + "/privkey.pem",
    RENEW_SCRIPT_PATH: basePath + "/renew-ssl.sh",
    GITHUB_REPOSITORY: values.githubRepository,
    COMPOSE_PROJECT: nextProject,
    DATABASE_VOLUME: nextProject + "_mongodb_data"
  };
};
coursecraftTask.generatedFields = [
  { label: "Project slug", token: "PROJECT_SLUG" },
  { label: "Project root", token: "PROJECT_ROOT" },
  { label: "Next.js project folder", token: "NEXTJS_PROJECT_NAME" },
  { label: "App checkout", token: "APP_PATH" },
  { label: "Compose project identity", token: "COMPOSE_PROJECT" },
  { label: "MongoDB volume identity", token: "DATABASE_VOLUME" },
  { label: "Persistent media directory", token: "UPLOAD_PATH" },
  { label: "MongoDB keyfile", token: "KEYFILE_PATH" },
  { label: "Website URL", token: "SITE_URL" },
  { label: "GitHub repository", token: "GITHUB_REPOSITORY" },
  { label: "Google OAuth callback", token: "GOOGLE_CALLBACK" },
  { label: "Nginx config path", token: "NGINX_CONFIG_PATH" },
  { label: "Certificate fullchain", token: "CERT_FULLCHAIN_PATH" },
  { label: "Certificate key", token: "CERT_KEY_PATH" },
  { label: "SSL renewal script", token: "RENEW_SCRIPT_PATH" }
];
coursecraftTask.fixedFields = [
  ["Docker services", "app, mongo, cloudflared"],
  ["Cloudflare service URL", "http://app:3000"],
  ["Next.js app port", "3000"],
  ["MongoDB service and host", "mongo / mongo:27017"],
  ["MongoDB database", "coursecraft"],
  ["MongoDB replica set", "rs0"],
  ["MongoDB image", "mongo:8.2.7"],
  ["MongoDB volume key", "mongodb_data"],
  ["Node build image", "node:24.13.0-slim"],
  ["Tunnel hostname root", "sothearak.online"]
];

// TASK: app2-private-https-nginx
const app2PrivateHttpsTask = {
  id: "app2-private-https-nginx",
  title: "Deploy App2 with Private HTTPS using Nginx",
  steps: [
    {
      title: "Architecture and prerequisites",
      subtitle: "Private DNS, Nginx HTTPS, and shared MongoDB",
      blocks: [
        diagram(code(
          "LAN browser → private DNS: [[HOSTNAME]] → [[SERVER_IP]]",
          "                         ↓ Nginx HTTPS :443",
          "                         ↓ app:3000 → Next.js",
          "                         ↓ shared-mongo:27017",
          "Let's Encrypt DNS-01 → Cloudflare DNS API"
        )),
        table(["Setting", "Generated value"], [
          ["Hostname", "[[HOSTNAME]]"], ["LAN server IP", "[[SERVER_IP]]"],
          ["App directory", "[[APP_PATH]]"], ["Database", "[[DATABASE_NAME]]"]
        ]),
        note("Cloudflare proves domain ownership for the certificate only. Web traffic stays on your LAN and goes directly to Nginx; this task does not use Cloudflare Tunnel or require a public A record.", "danger"),
        note("Only one service can bind the selected IP on ports 80 and 443. Inspect existing [[APP_NAME]] proxy services first; do not stop CourseCraft's Nginx or Cloudflare Tunnel.")
      ]
    },
    {
      title: "Inspect ports and back up [[APP_NAME]]",
      subtitle: "Check the current proxy before changing it",
      blocks: [
        command("Inspect containers and listeners", "Shell", code(
          "cd \"[[APP_PATH]]\"",
          "sudo docker ps --format 'table {{.Names}}\\t{{.Ports}}'",
          "sudo ss -tulnp | grep -E ':(80|443)\\b' || true"
        )),
        command("Back up Compose and Caddy files", "Shell", code(
          "cd \"[[APP_PATH]]\"",
          "cp compose.yaml compose.yaml.before-nginx.bak",
          "[ ! -f Caddyfile ] || cp Caddyfile Caddyfile.bak"
        )),
        note("If [[APP_NAME]]'s Compose project still defines Caddy, stop only that app's service and remove it from its final Compose file. If another proxy owns the target IP and ports, inspect it first.", "danger"),
        command("Stop Caddy only if it belongs to this app", "Shell", code(
          "cd \"[[APP_PATH]]\"",
          "sudo docker compose stop caddy"
        )),
        note("Do not run the Caddy command unless Caddy belongs to this app's Compose project. Preserve CourseCraft services and their internal tunnel route.", "danger")
      ]
    },
    {
      title: "Create a scoped Cloudflare DNS token",
      subtitle: "Protect the Certbot credential file",
      blocks: [
        para("Create a Cloudflare Custom API token with Zone / DNS / Edit and Zone / Zone / Read permissions. Limit it to the specific zone [[DOMAIN_ZONE]]. This is a DNS API token, not a Tunnel token."),
        { type: "references", title: "Cloudflare", items: [["Manage API tokens", "https://dash.cloudflare.com/profile/api-tokens"]] },
        command("Create protected directories and credential file", "Shell", code(
          "sudo mkdir -p \"[[CERTBOT_ROOT]]\" \"[[LETSENCRYPT_ROOT]]\"",
          "sudo chmod 700 \"[[CERTBOT_ROOT]]\"",
          "sudo nano \"[[CLOUDFLARE_INI_PATH]]\""
        )),
        command("Certbot credential format", "INI", code("dns_cloudflare_api_token = PASTE_REAL_TOKEN_HERE")),
        command("Protect and check the credentials", "Shell", code(
          "sudo chown root:root \"[[CLOUDFLARE_INI_PATH]]\"",
          "sudo chmod 600 \"[[CLOUDFLARE_INI_PATH]]\"",
          "sudo grep -qE '^\\s*dns_cloudflare_api_token\\s*=' \"[[CLOUDFLARE_INI_PATH]]\" && echo 'Token key found'"
        )),
        note("Use the exact INI key. Never paste the real token into Webdoc, Git, chat, or logs. Do not use CLOUDFLARE_API_TOKEN=... in this INI file.", "danger")
      ]
    },
    {
      title: "Issue a certificate with DNS-01",
      subtitle: "No public web ports are needed for validation",
      blocks: [
        command("Request a Let's Encrypt certificate", "Shell", code(
          "sudo docker run --rm \\",
          "  -v \"[[LETSENCRYPT_ROOT]]:/etc/letsencrypt\" \\",
          "  -v \"[[CERTBOT_ROOT]]:/cloudflare:ro\" \\",
          "  certbot/dns-cloudflare certonly --dns-cloudflare \\",
          "  --dns-cloudflare-credentials /cloudflare/cloudflare.ini \\",
          "  --dns-cloudflare-propagation-seconds 60 --non-interactive --agree-tos \\",
          "  --email YOUR_EMAIL_ADDRESS -d \"[[HOSTNAME]]\""
        )),
        command("Check certificate files before starting Nginx", "Shell", code(
          "sudo ls -l \"[[CERTIFICATE_DIRECTORY]]\""
        )),
        note("Replace YOUR_EMAIL_ADDRESS with a real renewal-notice address. Confirm fullchain.pem and privkey.pem exist. Keep the complete Let's Encrypt directory mounted because live certificates link into its archive directory.", "danger")
      ]
    },
    {
      title: "Configure Nginx for HTTPS",
      subtitle: "Redirect HTTP and proxy to Next.js",
      blocks: [
        command("Create the Nginx config directory", "Shell", code(
          "cd \"[[APP_PATH]]\"",
          "mkdir -p nginx/conf.d",
          "nano \"[[NGINX_CONFIG_PATH]]\""
        )),
        command("nginx/conf.d/app.conf", "Nginx", code(
          "server {",
          "    listen 80;",
          "    server_name [[HOSTNAME]];",
          "    return 301 https://$host$request_uri;",
          "}",
          "",
          "server {",
          "    listen 443 ssl;",
          "    server_name [[HOSTNAME]];",
          "    ssl_certificate     [[CERT_FULLCHAIN_PATH]];",
          "    ssl_certificate_key [[CERT_KEY_PATH]];",
          "    ssl_protocols TLSv1.2 TLSv1.3;",
          "    client_max_body_size 14m;",
          "    location / {",
          "        proxy_pass http://app:3000;",
          "        proxy_http_version 1.1;",
          "        proxy_set_header Host $host;",
          "        proxy_set_header X-Forwarded-Host $host;",
          "        proxy_set_header X-Forwarded-Proto https;",
          "        proxy_set_header X-Real-IP $remote_addr;",
          "        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;",
          "        proxy_read_timeout 300s;",
          "        proxy_send_timeout 300s;",
          "    }",
          "}"
        )),
        note("Nginx reaches the app at the Compose service URL app:3000. Do not use localhost:3000 inside the Nginx container.")
      ]
    },
    {
      title: "Connect to the shared CourseCraft MongoDB",
      subtitle: "Use mongo-shared and choose the database intentionally",
      blocks: [
        command("Inspect the external network", "Shell", code("sudo docker network inspect mongo-shared")),
        command("Create mongo-shared only if it is missing", "Shell", code(
          "sudo docker network inspect mongo-shared >/dev/null 2>&1 || sudo docker network create mongo-shared"
        )),
        para("The existing CourseCraft MongoDB must join mongo-shared with alias shared-mongo. Merge these entries into Project 1's existing Compose configuration without replacing its other networks, then apply during a planned window."),
        command("Network section to merge into Project 1 Compose", "YAML", code(
          "services:",
          "  mongo:",
          "    networks:",
          "      mongo-shared:",
          "        aliases:",
          "          - shared-mongo",
          "",
          "networks:",
          "  mongo-shared:",
          "    external: true"
        )),
        table(["Database choice", "Name"], [
          ["Use the same CourseCraft data", "coursecraft"],
          ["Separate database for this app", "coursecraft_app2"]
        ]),
        command("Set MONGODB_URI in the Compose interpolation file", "Shell", code(
          "cd \"[[APP_PATH]]\"",
          "nano .env",
          "chmod 600 .env"
        )),
        command("MONGODB_URI format for the single-node replica set", "Text", code(
          "MONGODB_URI=\"mongodb://YOUR_MONGO_USER:URL_ENCODED_PASSWORD@shared-mongo:27017/[[DATABASE_NAME]]?authSource=admin&replicaSet=rs0&directConnection=true\""
        )),
        note("Replace the username and URL-encoded password with an account authorized for the chosen database. Keep .env outside Git and check .env.production for conflicting URLs or media paths.", "danger"),
        note("The existing MongoDB must use replica set rs0 and be reachable as shared-mongo on mongo-shared. Do not add a second MongoDB service to this app.")
      ]
    },
    {
      title: "Write the [[APP_NAME]] Docker Compose file",
      subtitle: "Run the app and Nginx without another database or Caddy",
      blocks: [
        command("Open compose.yaml", "Shell", code(
          "cd \"[[APP_PATH]]\"",
          "nano compose.yaml"
        )),
        command("Private HTTPS Compose configuration", "YAML", code(
          "name: [[APP_SLUG]]",
          "",
          "services:",
          "  app:",
          "    build:",
          "      context: .",
          "      dockerfile: Dockerfile",
          "      secrets:",
          "        - coursecraft_env",
          "    restart: unless-stopped",
          "    env_file:",
          "      - .env.production",
          "    environment:",
          "      MONGODB_URI: \"${MONGODB_URI:?MONGODB_URI required}\"",
          "      MEDIA_LOCAL_DIRECTORY: /data/coursecraft/uploads",
          "      AUTH_URL: https://[[HOSTNAME]]",
          "      NEXTAUTH_URL: https://[[HOSTNAME]]",
          "      AUTH_TRUST_HOST: \"true\"",
          "    volumes:",
          "      - /data/coursecraft/uploads:/data/coursecraft/uploads",
          "    expose:",
          "      - \"3000\"",
          "    networks:",
          "      - internal",
          "      - mongo-shared",
          "",
          "  nginx:",
          "    image: nginx:stable-alpine",
          "    restart: unless-stopped",
          "    ports:",
          "      - \"[[SERVER_IP]]:80:80\"",
          "      - \"[[SERVER_IP]]:443:443\"",
          "    volumes:",
          "      - ./nginx/conf.d:/etc/nginx/conf.d:ro",
          "      - [[LETSENCRYPT_ROOT]]:/etc/letsencrypt:ro",
          "    depends_on:",
          "      - app",
          "    networks:",
          "      - internal",
          "",
          "networks:",
          "  internal:",
          "  mongo-shared:",
          "    external: true",
          "",
          "secrets:",
          "  coursecraft_env:",
          "    file: ./.env.production"
        )),
        note("The build secret works only if the existing Dockerfile consumes coursecraft_env. Keep a single services, networks, and secrets section. This app intentionally has no mongo or caddy service.", "danger"),
        note("The bind mount shares CourseCraft uploads at /data/coursecraft/uploads. Published ports bind only to the selected private LAN address.")
      ]
    },
    {
      title: "Configure private DNS and LAN access",
      subtitle: "Route LAN clients to the private IP",
      blocks: [
        para("Add a local DNS override in your router, Pi-hole, or AdGuard Home for devices on the LAN."),
        command("Private DNS record", "Text", code("[[HOSTNAME]] → [[SERVER_IP]]")),
        command("Temporary hosts-file test on one Mac", "Shell", code("sudo nano /etc/hosts")),
        para("Add this line to the hosts file and save it:"),
        command("Local hosts entry", "Text", code("[[SERVER_IP]] [[HOSTNAME]]")),
        command("Optional UFW rules for the verified LAN subnet", "Shell", code(
          "sudo ufw allow from [[LAN_CIDR]] to any port 443 proto tcp",
          "sudo ufw allow from [[LAN_CIDR]] to any port 80 proto tcp",
          "sudo ufw status numbered"
        )),
        note("Verify the subnet before applying firewall rules. Cloudflare must host the zone for DNS-01, but [[APP_NAME]] needs no public A record. A public DNS record pointing to a private IP does not provide internet access.", "danger")
      ]
    },
    {
      title: "Start and verify [[APP_NAME]]",
      subtitle: "Check Compose, the certificate, and Auth.js redirects",
      blocks: [
        command("Validate and start the app", "Shell", code(
          "cd \"[[APP_PATH]]\"",
          "sudo docker compose config --quiet",
          "sudo docker compose up -d --build --remove-orphans",
          "sudo docker compose ps",
          "sudo docker compose exec nginx nginx -t"
        )),
        note("Confirm the certificate exists and the private IP has no other service listening on ports 80 and 443 before starting. --remove-orphans only affects this Compose project. Never use docker compose down -v on live data.", "danger"),
        command("Test HTTPS without relying on DNS", "Shell", code(
          "curl -Iv --resolve [[HOSTNAME]]:443:[[SERVER_IP]] \\",
          "  https://[[HOSTNAME]]/"
        )),
        list([
          "The trusted certificate matches [[HOSTNAME]].",
          "The app returns 200 or an expected authentication redirect such as 307.",
          "The Location header starts with https://, not http://.",
          "A LAN device with private DNS opens https://[[HOSTNAME]]/ without a port suffix."
        ]),
        command("Inspect logs and listeners", "Shell", code(
          "cd \"[[APP_PATH]]\"",
          "sudo docker compose logs --tail=100 nginx app",
          "sudo ss -tulnp | grep -E ':(80|443)\\b'",
          "sudo docker ps --format 'table {{.Names}}\\t{{.Ports}}'"
        )),
        command("Recreate only the app if Auth.js redirects to HTTP", "Shell", code(
          "cd \"[[APP_PATH]]\"",
          "sudo docker compose up -d --no-deps --force-recreate app"
        )),
        note("If redirects are wrong, inspect AUTH_URL, NEXTAUTH_URL, AUTH_TRUST_HOST, and X-Forwarded-Proto. Docker ports may bypass UFW; enforce LAN-only policy at the router or Docker firewall layer too.", "danger")
      ]
    },
    {
      title: "Automate certificate renewal",
      subtitle: "Renew through DNS-01 and reload Nginx",
      blocks: [
        command("Create the renewal script", "Shell", code("sudo nano \"[[RENEW_SCRIPT_PATH]]\"")),
        command("Renew and reload Nginx", "Bash", code(
          "#!/usr/bin/env bash",
          "set -euo pipefail",
          "",
          "docker run --rm \\",
          "  -v \"[[LETSENCRYPT_ROOT]]:/etc/letsencrypt\" \\",
          "  -v \"[[CERTBOT_ROOT]]:/cloudflare:ro\" \\",
          "  certbot/dns-cloudflare renew --quiet",
          "",
          "cd \"[[APP_PATH]]\"",
          "docker compose exec -T nginx nginx -t",
          "docker compose exec -T nginx nginx -s reload"
        )),
        command("Protect, dry-run, and schedule renewal", "Shell", code(
          "sudo chmod 700 \"[[RENEW_SCRIPT_PATH]]\"",
          "sudo docker run --rm \\",
          "  -v \"[[LETSENCRYPT_ROOT]]:/etc/letsencrypt\" \\",
          "  -v \"[[CERTBOT_ROOT]]:/cloudflare:ro\" \\",
          "  certbot/dns-cloudflare renew --dry-run",
          "sudo crontab -e"
        )),
        command("Daily renewal check", "Cron", code(
          "15 3 * * * [[RENEW_SCRIPT_PATH]] >> /var/log/[[APP_SLUG]]-cert-renew.log 2>&1"
        )),
        note("Keep the complete Let's Encrypt directory persistent and backed up. Protect certificate private keys and Cloudflare API credentials; never commit them.", "danger")
      ]
    },
    {
      title: "Troubleshoot and confirm the deployment",
      subtitle: "Check DNS, ports, credentials, and shared storage",
      blocks: [
        table(["Symptom", "Check"], [
          ["Certbot cannot find dns_cloudflare_api_token", "Use the exact INI key and root-only credential permissions."],
          ["Certbot authorization fails", "Check token DNS Edit and Zone Read permissions, selected zone, and expiration."],
          ["Nginx fails to start", "Check certificate paths, mounts, nginx -t, and port 443 conflicts."],
          ["Connection refused", "Check Nginx status, private IP binding, and published ports."],
          ["Hostname does not resolve on LAN", "Check the local DNS override or hosts-file entry."],
          ["Wrong site appears", "Check LAN DNS, requested hostname, and Nginx server_name."],
          ["Auth.js redirects to HTTP", "Check AUTH_URL, NEXTAUTH_URL, AUTH_TRUST_HOST, and X-Forwarded-Proto."],
          ["Uploads fail", "Check the shared bind mount and container UID/GID permissions."],
          ["MongoDB connection fails", "Check mongo-shared, shared-mongo alias, credentials, and replica set rs0."]
        ]),
        list([
          "The app is reachable only from the intended LAN or VPN.",
          "Nginx serves a trusted certificate for [[HOSTNAME]] and redirects HTTP to HTTPS.",
          "The Cloudflare DNS token is scoped and stored outside Git.",
          "The app uses the intended database [[DATABASE_NAME]].",
          "CourseCraft MongoDB and its existing proxy/tunnel services remain healthy.",
          "No docker compose down -v command was used."
        ]),
        note("This guide is a playbook based on the attached document. It does not verify the actual LAN, firewall, DNS, Compose files, credentials, database permissions, or running containers. Check those before applying changes.", "danger")
      ]
    }
  ]
};
app2PrivateHttpsTask.category = "Ubuntu server";
app2PrivateHttpsTask.icon = "A2";
app2PrivateHttpsTask.description = "Serve a LAN-only Next.js app over trusted HTTPS with Nginx, Cloudflare DNS-01, and shared MongoDB.";
app2PrivateHttpsTask.detailTitle = "Deploy [[APP_NAME]] with Private HTTPS using Nginx";
app2PrivateHttpsTask.guideHeading = "Private HTTPS deployment";
app2PrivateHttpsTask.settingsHint = "Change the application name to generate its slug, hostname, Compose project, and app path. Update the private IP, DNS zone, LAN subnet, and database name to match your environment. The parent CourseCraft paths and shared MongoDB network remain fixed.";
app2PrivateHttpsTask.sourceNotice = "This guide is LAN-only: Cloudflare is used for DNS-01 certificate validation, not to proxy web traffic. It assumes the existing CourseCraft MongoDB service and shared uploads directory. It does not configure Cloudflare Tunnel or public ingress.";
app2PrivateHttpsTask.tags = ["Ubuntu", "Nginx", "Let's Encrypt", "Cloudflare DNS", "Next.js", "MongoDB"];
app2PrivateHttpsTask.defaults = {
  appName: "App2",
  domainZone: "sothearak.online",
  serverIp: "192.168.71.30",
  lanSubnet: "192.168.71.0/24",
  databaseName: "coursecraft"
};
app2PrivateHttpsTask.variables = [
  { key: "appName", token: "APP_NAME", label: "Application name", priority: "recommended", validation: "projectLabel", maxLength: 54, hint: "Enter a display name. Webdoc generates a lowercase hostname and Compose slug from it.", help: "Use letters and numbers with spaces or hyphens between words." },
  { key: "domainZone", token: "DOMAIN_ZONE", label: "DNS zone", priority: "recommended", validation: "domain", maxLength: 253, hint: "The Cloudflare zone that will host the DNS-01 validation record.", help: "Enter a domain such as example.com." },
  { key: "serverIp", token: "SERVER_IP", label: "Private server IP", priority: "recommended", validation: "privateIpv4", maxLength: 15, hint: "The LAN address Nginx will bind to.", help: "Enter a private IPv4 address in 10/8, 172.16/12, or 192.168/16." },
  { key: "lanSubnet", token: "LAN_CIDR", label: "LAN subnet", priority: "optional", validation: "privateCidr", maxLength: 18, hint: "Used by optional UFW rules. Verify the real network prefix.", help: "Enter a private IPv4 subnet such as 192.168.71.0/24." },
  { key: "databaseName", token: "DATABASE_NAME", label: "MongoDB database", priority: "optional", validation: "database", maxLength: 64, hint: "Use coursecraft for the same data or coursecraft_app2 for a separate database.", help: "Use letters, numbers, underscores, or hyphens." }
];
app2PrivateHttpsTask.deriveTokens = (values) => {
  const slug = values.appName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const host = slug + "." + values.domainZone.toLowerCase();
  const parentPath = "/opt/coursecraft";
  const certbotPath = parentPath + "/certbot";
  const letsEncryptPath = parentPath + "/letsencrypt";
  const appPath = parentPath + "/" + slug;
  return {
    APP_SLUG: slug,
    HOSTNAME: host,
    APP_URL: "https://" + host,
    SERVER_IP: values.serverIp,
    LAN_CIDR: values.lanSubnet,
    APP_PATH: appPath,
    NGINX_CONFIG_PATH: appPath + "/nginx/conf.d/app.conf",
    CERTBOT_ROOT: certbotPath,
    CLOUDFLARE_INI_PATH: certbotPath + "/cloudflare.ini",
    LETSENCRYPT_ROOT: letsEncryptPath,
    CERTIFICATE_DIRECTORY: letsEncryptPath + "/live/" + host,
    CERT_FULLCHAIN_PATH: "/etc/letsencrypt/live/" + host + "/fullchain.pem",
    CERT_KEY_PATH: "/etc/letsencrypt/live/" + host + "/privkey.pem",
    RENEW_SCRIPT_PATH: parentPath + "/renew-" + slug + "-certificate.sh",
    DATABASE_NAME: values.databaseName,
    COMPOSE_PROJECT: slug
  };
};
app2PrivateHttpsTask.generatedFields = [
  { label: "Application slug", token: "APP_SLUG" },
  { label: "Hostname", token: "HOSTNAME" },
  { label: "HTTPS URL", token: "APP_URL" },
  { label: "Private server IP", token: "SERVER_IP" },
  { label: "LAN subnet", token: "LAN_CIDR" },
  { label: "Compose project", token: "COMPOSE_PROJECT" },
  { label: "App directory", token: "APP_PATH" },
  { label: "Nginx config", token: "NGINX_CONFIG_PATH" },
  { label: "Certbot directory", token: "CERTBOT_ROOT" },
  { label: "Cloudflare credentials file", token: "CLOUDFLARE_INI_PATH" },
  { label: "Let's Encrypt directory", token: "LETSENCRYPT_ROOT" },
  { label: "Certificate directory", token: "CERTIFICATE_DIRECTORY" },
  { label: "MongoDB database", token: "DATABASE_NAME" },
  { label: "Renewal script", token: "RENEW_SCRIPT_PATH" }
];
app2PrivateHttpsTask.fixedFields = [
  ["Parent project directory", "/opt/coursecraft"],
  ["Shared MongoDB network and alias", "mongo-shared / shared-mongo"],
  ["MongoDB service URL", "shared-mongo:27017"],
  ["Shared uploads directory", "/data/coursecraft/uploads"],
  ["Docker services in this task", "app, nginx"],
  ["Next.js app port", "3000"],
  ["Nginx image", "nginx:stable-alpine"],
  ["HTTP and HTTPS ports", "80 and 443"],
  ["Certificate method", "Let's Encrypt DNS-01 via Cloudflare"],
  ["Cloudflare Tunnel", "Not used"]
];

window.WEBDOC_TASKS = [wordpressTask, coursecraftTask, app2PrivateHttpsTask];
})();
