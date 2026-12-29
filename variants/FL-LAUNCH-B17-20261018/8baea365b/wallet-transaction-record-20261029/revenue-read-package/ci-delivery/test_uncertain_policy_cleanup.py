import contextlib, importlib.util, io, json, tempfile, unittest
from pathlib import Path

class UncertainCreationCleanup(unittest.TestCase):
    def test_lost_post_response_has_one_read_only_attribution_and_never_replays(self):
        for mode in ['unique_new_rule','no_new_rule','ambiguous_new_rules','original_rule_changed']:
            with self.subTest(mode=mode), tempfile.TemporaryDirectory() as td:
                root=Path(td);(root/'evidence').mkdir()
                spec=importlib.util.spec_from_file_location('control_'+mode,Path(__file__).with_name('controlled-ci-once.py'))
                m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
                m.E=root/'evidence'
                commit='a'*40
                (m.E/'LOCAL-TRANSPORT-SEAL-R3.json').write_text(json.dumps({'commit':commit}))
                original={'total_count':1,'branch_policies':[{'id':55822208,'name':'dev','type':'branch'}]}
                (m.E/'PREFLIGHT-METADATA.json').write_text(json.dumps({'branch_policy':original}))
                state=json.loads(json.dumps(original));calls=[]
                def api(endpoint,method='GET',body=None,binary=False):
                    calls.append((endpoint,method,body))
                    if '/git/ref/' in endpoint:return {'object':{'sha':commit}}
                    if endpoint.endswith('/secrets'):return {'secrets':[{'name':'CLOUDFLARE_DEV_API_TOKEN'},{'name':'CLOUDFLARE_DEV_ACCOUNT_ID'}]}
                    if endpoint.endswith('/environments/'+m.ENV):return {'id':18871489377,'deployment_branch_policy':{'protected_branches':False,'custom_branch_policies':True}}
                    if endpoint==m.POLICIES and method=='GET':return json.loads(json.dumps(state))
                    if endpoint==m.POLICIES and method=='POST':
                        if mode!='no_new_rule':
                            state['branch_policies'].append({'id':70000001,'name':m.BRANCH,'type':'branch'})
                        if mode=='ambiguous_new_rules':
                            state['branch_policies'].append({'id':70000002,'name':'other','type':'branch'})
                        if mode=='original_rule_changed':state['branch_policies'][0]['name']='changed'
                        state['total_count']=len(state['branch_policies'])
                        raise m.Stop('GITHUB_API_POST_RESPONSE_LOST')
                    if method=='DELETE':
                        self.assertEqual(endpoint,m.POLICIES+'/70000001')
                        state['branch_policies']=[v for v in state['branch_policies'] if v['id']!=70000001]
                        state['total_count']=len(state['branch_policies'])
                        return None
                    self.fail('Unexpected API operation: '+method+' '+endpoint)
                m.api=api
                with contextlib.redirect_stdout(io.StringIO()):
                    self.assertEqual(m.main(),1)
                result=json.loads((m.E/'CONTROLLED-RUN-RESULT.json').read_text())
                self.assertEqual(sum(c[1]=='POST' for c in calls),1)
                self.assertFalse(any('/dispatches' in c[0] for c in calls))
                deletes=[c for c in calls if c[1]=='DELETE']
                if mode=='unique_new_rule':
                    self.assertEqual(len(deletes),1)
                    self.assertTrue(result['temporaryPolicy']['removed'])
                    self.assertEqual(m.projection(state),m.projection(original))
                    self.assertEqual(result['policyCreation']['uniquelyAttributedNewId'],70000001)
                elif mode=='no_new_rule':
                    self.assertEqual(deletes,[])
                    self.assertTrue(result['temporaryPolicy']['originalRulesEqual'])
                    self.assertFalse(result['temporaryPolicy']['newRulePresent'])
                else:
                    self.assertEqual(deletes,[])
                    self.assertEqual(result['status'],'STOP_POLICY_CLEANUP_UNCONFIRMED')
                post_index=next(i for i,c in enumerate(calls) if c[1]=='POST')
                after_post=[c for c in calls[post_index+1:] if c[1]=='GET']
                self.assertEqual(len(after_post),2 if mode=='unique_new_rule' else 1)

if __name__=='__main__':unittest.main()

