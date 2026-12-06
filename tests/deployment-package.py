import hashlib,json,pathlib,stat,subprocess,unittest,zipfile,shutil
ROOT=pathlib.Path(__file__).resolve().parents[1]
OUT=ROOT/'deployment'
class DeploymentTests(unittest.TestCase):
 def test_public_members_and_hidden_rules(self):
  with zipfile.ZipFile(OUT/'passblinds-public.zip') as archive:
   names=archive.namelist();self.assertIn('.htaccess',names)
   for name in ['index.html','catalog/index.html','404.html','api/quote.php','robots.txt','sitemap.xml','passblinds-catalog.pdf']:self.assertIn(name,names)
   self.assertEqual(len(names),len(set(names)))
   for name in names:
    self.assertFalse(any(p in ['.git','.vite','server','vendor','runtime','tests','node_modules'] for p in pathlib.PurePosixPath(name).parts),name)
    self.assertFalse(name.endswith(('.map','.ts','.tsx')),name)
    self.assertFalse('mail-config' in name or '.env' in name,name)
    if name.endswith('.php'):self.assertEqual(name,'api/quote.php')
 def test_archive_paths_modes_and_content(self):
  for filename,directory,mode in [('passblinds-public.zip','public_html',0o644),('passblinds-private.zip','private_backend',0o600)]:
   with zipfile.ZipFile(OUT/filename) as archive:
    self.assertIsNone(archive.testzip())
    disk={p.relative_to(OUT/directory).as_posix() for p in (OUT/directory).rglob('*') if p.is_file()}
    self.assertEqual(set(archive.namelist()),disk)
    for info in archive.infolist():
     path=pathlib.PurePosixPath(info.filename)
     self.assertFalse(path.is_absolute());self.assertNotIn('..',path.parts)
     self.assertEqual(stat.S_IFMT(info.external_attr>>16),stat.S_IFREG)
     self.assertEqual(stat.S_IMODE(info.external_attr>>16),mode)
     self.assertEqual(archive.read(info), (OUT/directory/info.filename).read_bytes())
 def test_locked_production_dependency_only(self):
  installed=json.loads((OUT/'private_backend/vendor/composer/installed.json').read_text())
  self.assertFalse(installed['dev']);self.assertEqual(installed['dev-package-names'],[])
  self.assertEqual([p['name'] for p in installed['packages']],['phpmailer/phpmailer'])
  with zipfile.ZipFile(OUT/'passblinds-private.zip') as archive:
   names=archive.namelist()
   self.assertIn('vendor/phpmailer/phpmailer/LICENSE',names)
   self.assertIn('mail-config.example.php',names)
   for name in names:
    self.assertFalse(any(part in ['runtime','tests','test','examples','.git','node_modules'] for part in pathlib.PurePosixPath(name).parts),name)
    self.assertNotEqual(pathlib.PurePosixPath(name).name,'mail-config.php')
    self.assertFalse('get_oauth_token.php' in name,name)
 def test_public_artifact_matches_clean_build(self):
  for file in (OUT/'public_html').rglob('*'):
   if file.is_file():self.assertEqual(file.read_bytes(),(ROOT/'dist'/file.relative_to(OUT/'public_html')).read_bytes())
 def test_private_separation_and_permissions(self):
  private=(OUT/'private_backend').resolve();public=(OUT/'public_html').resolve()
  self.assertFalse(private.is_relative_to(public))
  self.assertEqual(stat.S_IMODE(private.stat().st_mode),0o700)
  for file in private.rglob('*'):
   self.assertFalse(file.is_symlink())
   self.assertEqual(stat.S_IMODE(file.stat().st_mode),0o700 if file.is_dir() else 0o600)
 def test_checksums(self):
  entries=(OUT/'checksums.sha256').read_text().splitlines();self.assertGreater(len(entries),100)
  for line in entries:
   digest,name=line.split('  ',1);self.assertEqual(hashlib.sha256((OUT/name).read_bytes()).hexdigest(),digest,name)
 def test_example_has_no_active_credentials(self):
  code='$c=require $argv[1];if($c["smtp"]["password"]!==""||$c["smtp"]["host"]!==""||$c["rate_limit_secret"]!=="")exit(1);'
  subprocess.run(['php','-r',code,str(OUT/'private_backend/mail-config.example.php')],check=True,capture_output=True)
 def test_archive_extracted_autoload_is_portable(self):
  temp=ROOT/'.tools/phase6/extracted-private'
  if temp.exists():shutil.rmtree(temp)
  temp.mkdir(mode=0o700)
  with zipfile.ZipFile(OUT/'passblinds-private.zip') as archive:archive.extractall(temp)
  code='require $argv[1];foreach(["PassBlinds\\\\QuoteService","PassBlinds\\\\RateLimiter","PassBlinds\\\\PrivateFiles","PassBlinds\\\\DeliveryGuard","PassBlinds\\\\SmtpMailer","PHPMailer\\\\PHPMailer\\\\PHPMailer"] as $class){if(!class_exists($class))throw new RuntimeException("Autoload failed");}'
  # PHP quoted strings use doubled backslashes to represent namespace separators.
  subprocess.run(['php','-r',code,str(temp/'vendor/autoload.php')],check=True,capture_output=True)
if __name__=='__main__':unittest.main(verbosity=2)
